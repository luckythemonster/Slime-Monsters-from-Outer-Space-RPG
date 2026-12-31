#!/usr/bin/env node
// Pure-Node tests of the field's own rules (no Phaser, no browser): the deadline clock (src/engine/Deadline.js)
// and the room's word (src/engine/Noise.js). Prints one JSON line per group and a summary line; exits non-zero on
// any failure.
//
//   node tests/field.test.mjs

import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as Deadline from '../src/engine/Deadline.js';
import { FIELD, NOISE_VAR, FieldMeter, noiseRecord, letters, letterInk, WORD_INK, shown, addLetters, setLetters, thinLevel, tilesApart } from '../src/engine/Noise.js';
import { beamAt, beamHits } from '../src/engine/Beams.js';
import { Chatter, current } from '../src/engine/Chatter.js';
import { PUDDLE_FLAG, canPour, isGap, isPuddle } from '../src/engine/Puddle.js';
import { stepMs } from '../src/config.js';
import { LEAN_PERIOD, WALK_DOWN, flipped, leanStepMs, makeClock, slideAll, tickClock } from '../src/engine/Lean.js';
import { EventRunner } from '../src/engine/EventRunner.js';
import { EMPTIED, applyCollision, isEmptied } from '../src/engine/Collision.js';
import { applyOptimize, optimizable, optimizePlan } from '../src/engine/Optimize.js';
import { slotRows } from '../src/engine/SaveSlots.js';
import { services } from '../src/engine/services.js';
import { VIOLATIONS, PAGES, CASES, STAMPS, PAGES_PER_STAMP, COUNTS, stampPage } from '../src/engine/Paperwork.js';
import { optionRows } from '../src/ui/Options.js';
import { Steering, TURN_MS } from '../src/engine/Steering.js';
import { evaluate } from '../src/engine/Conditions.js';
import { BeatClock } from '../src/engine/battle/BeatClock.js';
import { SLOW_BPM, SLOW_MS, SlowHold, armAt, armPose, chordOffset } from '../src/engine/SlowBeat.js';
import { facedLandmark, isRoof, landmarkState, setLandmark } from '../src/engine/Landmark.js';
import { leaderOf } from '../src/engine/Party.js';
import { GameState } from '../src/engine/GameState.js';
import { LEDGER_MAX, LEDGER_EARLIER, favoriteRiff, ledgerTotals } from '../src/engine/Stats.js';
import { tabsPage, ledgerPage, dollars } from '../src/engine/Tabs.js';
import { gradeShow, noteShow, zinePage } from '../src/engine/Zine.js';
import { ensurePhotos, takePhoto, photoOf, latestPhoto, peekPhotos } from '../src/engine/Photos.js';
import { lyricChoices, lyricOf, writeLyric, lyricsPage } from '../src/engine/Lyrics.js';
import { longboxPage } from '../src/engine/Longbox.js';
import { plateFor, defaultOrder, validOrder, writeSetlist, setlistOf, songOfRound } from '../src/engine/Setlist.js';
import { bankOf, clauseOf, learnClause, pastDue, twoRows } from '../src/engine/Terms.js';
import { BreathClock, blocksOf, breathNow, canShout, gapEnds, gapsOf, isCovered, isOpenGap, layClause, setBreath, shoutAt, shoutRows } from '../src/engine/Clause.js';
import { nextFor } from '../src/engine/NextLine.js';
import { mapSize } from '../src/engine/MapLoader.js';
import { ensureCrateVars, crateView, sawRecords, keepRecord, crateCount } from '../src/engine/Crates.js';
import { compileSong, validateSong } from '../src/audio/Sequencer.js';
import { METERS, SCALES, blankTape, meeting, normalizeTape, placeNote, readTapes, stickyOnKit, stretchNote, tapeSong, writeTapes } from '../src/engine/FourTrack.js';
import { DIAL_SETS, dialValue, KNOCK_STEP_MS, KNOCK_WINDOW, knockAt, knockMatches, SECTION_13_SAVES, countSave, breakSaveRun, parseClock, isEightFiftyOne, ITEM_NO, jukeboxRows, BASS_BAND, BASS_OTHER } from '../src/engine/Secrets.js';
import { Settings } from '../src/engine/Settings.js';
import { boughtIn, branchesOf, refundBranch } from '../src/engine/Practice.js';
import { TIMING_WINDOWS } from '../src/engine/battle/BeatClock.js';
import { judgeCount } from '../src/ui/CountIn.js';
import { SONGS } from '../src/audio/songs/index.js';

const DATA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data');
const readJson = (name) => JSON.parse(readFileSync(path.join(DATA, name), 'utf8'));
const gameData = { characters: readJson('characters.json'), items: readJson('items.json'), equipment: readJson('equipment.json'), start: readJson('start.json') };

let failures = 0;
let total = 0;
function group(name, fn) {
  const errors = [];
  const check = (cond, msg) => { total++; if (!cond) { errors.push(msg); failures++; } };
  try { fn(check); } catch (err) { errors.push(`threw: ${err && err.stack ? err.stack : err}`); failures++; }
  process.stdout.write(`${JSON.stringify({ test: name, ok: errors.length === 0, errors })}\n`);
}

async function groupAsync(name, fn) {
  const errors = [];
  const check = (cond, msg) => { total++; if (!cond) { errors.push(msg); failures++; } };
  try { await fn(check); } catch (err) { errors.push(`threw: ${err && err.stack ? err.stack : err}`); failures++; }
  process.stdout.write(`${JSON.stringify({ test: name, ok: errors.length === 0, errors })}\n`);
}

/** A new game's state with these vars and flags on it. */
function state(vars = {}, flags = {}) {
  const s = new GameState(gameData, null).newGame();
  Object.assign(s.vars, vars);
  Object.assign(s.flags, flags);
  return s;
}

// ---------------------------------------------------------------------------------------------
group('deadline: what the tag reads', (check) => {
  check(Deadline.formatClock(1200) === '20:00' && Deadline.formatClock(65) === '1:05' && Deadline.formatClock(9) === '0:09', 'minutes and two digits of seconds');
  check(Deadline.formatClock(1199.2) === '20:00' && Deadline.formatClock(0.4) === '0:01', 'a second shows until it is spent');
  check(Deadline.formatClock(0) === '0:00' && Deadline.formatClock(-3) === '0:00' && Deadline.formatClock(undefined) === '0:00', 'never below 0:00');

  check(Deadline.tag(state()) === null && Deadline.tag(null) === null, 'no label, no tag');
  const label = Deadline.tag(state({ deadlineLabel: 'RENT DUE' }));
  check(label.text === 'RENT DUE' && !label.live && !label.urgent && !label.out, 'a label alone is the tag');
  const pending = Deadline.tag(state({ deadlineLabel: 'EVICTION', deadlineValue: 'PENDING' }));
  check(pending.text === 'EVICTION: PENDING' && !pending.live, 'Chapter 2: EVICTION: PENDING, and nothing counts');
  check(!Deadline.isLive(state({ deadlineLabel: 'EVICTION', deadlineValue: 'PENDING' })) && !Deadline.isLive(state({ deadlineLeft: 10 })), 'a clock is a label and a number of seconds');
});

group('deadline: the clock', (check) => {
  const s = state({ deadlineLabel: 'EVICTION', deadlineValue: 'PENDING' });
  Deadline.start(s, { label: 'EVICTION', seconds: 1200 });
  let t = Deadline.tag(s);
  check(Deadline.isLive(s) && t.text === 'EVICTION: 20:00' && t.live && !t.urgent && !t.out, `it starts at twenty minutes: ${t.text}`);
  check(Deadline.tick(s, 100) === null && Deadline.tag(s).text === 'EVICTION: 20:00', 'a tenth of a second is not a second yet');
  for (let i = 0; i < 10; i++) Deadline.tick(s, 100);
  check(Deadline.tag(s).text === 'EVICTION: 19:59' && Math.abs(s.vars.deadlineLeft - 1198.9) < 1e-6, `a second of play is a second off: ${Deadline.tag(s).text}`);
  check(Deadline.tick(s, 60_000) === null && Math.abs(s.vars.deadlineLeft - 1198.65) < 1e-6, `no frame is longer than a quarter second: ${s.vars.deadlineLeft}`);
  check(Deadline.tick(s, -50) === null && Math.abs(s.vars.deadlineLeft - 1198.65) < 1e-6, 'and none runs backwards');

  // Above two minutes it is quiet. Under two minutes it is red, and every second ticks once.
  s.vars.deadlineLeft = 120.1;
  check(Deadline.tag(s).urgent === false && Deadline.tick(s, 50) === null, 'at two minutes it is still calm');
  const first = Deadline.tick(s, 100);
  t = Deadline.tag(s);
  check(first && first.second === true && !first.out && t.urgent === true && t.text === 'EVICTION: 2:00', `the second it goes under two minutes it ticks: ${JSON.stringify(first)} ${t.text}`);
  check(Deadline.tick(s, 100) === null, 'once a second, not once a frame');
  let ticks = 0;
  for (let i = 0; i < 40; i++) if (Deadline.tick(s, 250)) ticks += 1;
  check(ticks === 10, `ten seconds of play, ten ticks (${ticks})`);

  // 0:00: the phone buzzes once, the tag blinks, and nothing counts below it.
  s.vars.deadlineLeft = 0.2;
  const out = Deadline.tick(s, 250);
  t = Deadline.tag(s);
  check(out && out.out === true && s.vars.deadlineLeft === 0 && s.vars.deadlineOut === true && t.text === 'EVICTION: 0:00' && t.out && t.urgent, `it stops at 0:00: ${JSON.stringify(out)} ${t.text}`);
  check(Deadline.tick(s, 250) === null && Deadline.tick(s, 250) === null && s.vars.deadlineLeft === 0, 'and reports it once');
  check(Deadline.isLive(s), 'a clock at 0:00 is still the clock');

  // Stopping it leaves a word behind, and the save still knows it ran out.
  Deadline.stop(s, { label: 'EVICTION', value: 'FINALIZED' });
  t = Deadline.tag(s);
  check(!Deadline.isLive(s) && t.text === 'EVICTION: FINALIZED' && !t.live && !t.out && s.vars.deadlineOut === true, `stopped: ${t.text}`);
  check(Deadline.tick(s, 1000) === null, 'a stopped clock does not tick');

  const early = state();
  Deadline.start(early, { label: 'EVICTION', seconds: 300 });
  Deadline.stop(early, { value: 'PAID' });
  check(Deadline.tag(early).text === 'EVICTION: PAID' && early.vars.deadlineOut === undefined, 'stopped early, it never ran out');
  const none = state();
  Deadline.start(none, { label: 'EVICTION', seconds: 0 });
  check(none.vars.deadlineOut === true && Deadline.tag(none).out === true, 'a clock started with nothing on it is already out');
  const again = state({ deadlineOut: true });
  Deadline.start(again, { label: 'EVICTION', seconds: 60 });
  check(again.vars.deadlineOut === undefined && Deadline.tag(again).text === 'EVICTION: 1:00' && Deadline.tag(again).urgent, 'starting it again clears the last one');
  check(Deadline.URGENT_SECONDS === 120, 'red under two minutes');
});

// ---------------------------------------------------------------------------------------------
const ROOM = { noise: { word: 'SHHHHHHHHH', counter: 'ch03_shushes', creak: ['floor_creak'], onShush: 'ch03_shush', thin: 3 } };

group("noise: a map's record", (check) => {
  check(noiseRecord(null, state(), evaluate) === null && noiseRecord({}, state(), evaluate) === null && noiseRecord({ noise: {} }, state(), evaluate) === null, 'a map with no word is not listening');
  const rec = noiseRecord(ROOM, state(), evaluate);
  check(rec.word === 'SHHHHHHHHH' && rec.max === 10 && rec.decay === 2 && rec.counter === 'ch03_shushes' && rec.hold === null && rec.thin === 3, `the Library's word: ${JSON.stringify(rec)}`);
  check(rec.creak.join() === 'floor_creak' && rec.onShush === 'ch03_shush', 'its creaky tiles and its script');
  const bare = noiseRecord({ noise: { word: 'HUSH' } }, state(), evaluate);
  check(bare.max === 4 && bare.decay === 2 && bare.counter === null && bare.creak.length === 0 && bare.onShush === null && bare.thin === 0, 'defaults: two out a round, no counter, nothing creaks, the song stays whole');
  check(noiseRecord({ noise: { word: 'HUSH', decay: 0 } }, state(), evaluate).decay === 0, 'a decay of none is kept');

  const later = { noise: { word: 'SHHHHHHHHH', condition: 'flags.listening' } };
  check(noiseRecord(later, state(), evaluate) === null && noiseRecord(later, state({}, { listening: true }), evaluate).max === 10, 'a condition: no word until it holds');
  const held = { noise: { word: 'SHHHHHHHHH', hold: { at: 9, condition: 'flags.theSet' } } };
  check(noiseRecord(held, state(), evaluate).hold === null && noiseRecord(held, state({}, { theSet: true }), evaluate).hold === 9, 'a hold: nine, while its condition holds');
  check(noiseRecord({ noise: { word: 'HUSH', hold: { at: 30 } } }, state(), evaluate).hold === 4, 'never more than the word has');
});

group('noise: the letters', (check) => {
  const s = state();
  const rec = noiseRecord(ROOM, s, evaluate);
  check(letters(s) === 0 && shown(s, rec) === 0 && shown(s, null) === 0, 'none lit');
  let r = addLetters(s, rec, 3);
  check(r.letters === 3 && r.delta === 3 && r.shush === false && s.vars[NOISE_VAR] === 3 && shown(s, rec) === 3, `three light: ${JSON.stringify(r)}`);
  r = addLetters(s, rec, -1);
  check(r.letters === 2 && r.delta === -1 && !r.shush, 'one goes out');
  r = addLetters(s, rec, -9);
  check(r.letters === 0 && r.delta === -2 && !(NOISE_VAR in s.vars), 'never below none, and none is not kept in the save');
  check(addLetters(s, rec, 0).delta === 0 && addLetters(s, null, 4).delta === 0 && letters(s) === 0, 'nothing to light, or no room to hear it');

  addLetters(s, rec, 9);
  r = addLetters(s, rec, 4);
  check(r.letters === 10 && r.delta === 1 && r.shush === true, `the tenth is a Shush: ${JSON.stringify(r)}`);
  check(addLetters(s, rec, 1).shush === false && letters(s) === 10, 'once: a full word does not Shush again');
  check(setLetters(s, 0) === 0 && !(NOISE_VAR in s.vars) && setLetters(s, 14) === 10 && setLetters(s, 7.9, 10) === 7 && setLetters(s, -2) === 0 && setLetters(s, 'x') === 0, 'set outright, inside the word');
  check(setLetters(s, 6, 4) === 4, "a shorter word's letters");

  // A held word shows its number and nothing moves it.
  const hs = state({ [NOISE_VAR]: 2 }, { theSet: true });
  const held = noiseRecord({ noise: { word: 'SHHHHHHHHH', hold: { at: 9, condition: 'flags.theSet' } } }, hs, evaluate);
  check(shown(hs, held) === 9 && letters(hs) === 2, 'held at nine, over the two that were lit');
  r = addLetters(hs, held, 5);
  check(r.delta === 0 && r.shush === false && letters(hs) === 2 && shown(hs, held) === 9, 'nothing lights a held word');

  // The song thins with it: a voice for every three letters.
  const ts = state();
  check(thinLevel(ts, rec) === 0, 'whole at none');
  setLetters(ts, 2); check(thinLevel(ts, rec) === 0, 'whole at two');
  setLetters(ts, 3); check(thinLevel(ts, rec) === 1, 'a voice gone at three');
  setLetters(ts, 8); check(thinLevel(ts, rec) === 2, 'two at eight');
  setLetters(ts, 9); check(thinLevel(ts, rec) === 3, 'three at nine');
  check(thinLevel(ts, noiseRecord({ noise: { word: 'HUSH' } }, ts, evaluate)) === 0 && thinLevel(ts, null) === 0, 'a map that does not thin, and a map with no word');
  check(thinLevel(hs, { ...held, thin: 3 }) === 3, 'a held word thins by what it shows');
  check(tilesApart(3, 7, 5, 9) === 4 && tilesApart(5, 9, 5, 9) === 0 && tilesApart(8, 6, 5, 9) === 6, 'distance is counted in steps');
});

group('noise: on the field', (check) => {
  // docs/chapters/CH03_DESIGN.md "The SHHH meter": the numbers.
  check(FIELD.runTiles === 4 && FIELD.quietMs === 2000 && FIELD.nearTiles === 3 && FIELD.nearMs === 1000 && FIELD.freezeMs === 1200 && FIELD.chaseTiles === 8, `the spec's numbers: ${JSON.stringify(FIELD)}`);
  check(FIELD.chaseSight > FIELD.chaseTiles, 'an enemy she woke can see as far as she can be heard');

  const m = new FieldMeter();
  let lit = 0;
  for (let i = 0; i < 12; i++) lit += m.step({ ran: false });
  check(lit === 0, 'walking lights nothing');
  const runs = [];
  for (let i = 0; i < 9; i++) runs.push(m.step({ ran: true }));
  check(runs.join('') === '000100010', `running lights a letter every four tiles: ${runs.join('')}`);
  check(m.step({ creak: true }) === 1 && m.step({ creak: true }) === 1, 'a creaky board lights one, every time');
  m.reset();
  for (let i = 0; i < 3; i++) m.step({ ran: true });
  check(m.step({ ran: true, creak: true }) === 2, 'the fourth running step, onto a creaky board, lights two');
  // Walking steps do not spend the run count: three run, one walked, one run is the fourth.
  m.reset();
  for (let i = 0; i < 3; i++) m.step({ ran: true });
  check(m.step({ ran: false }) === 0 && m.step({ ran: true }) === 1, 'a walked step in between does not start the count over');

  // Quiet: standing or walking puts one out every two seconds.
  const q = new FieldMeter();
  const outs = [];
  for (let i = 0; i < 20; i++) outs.push(q.tick(250));
  check(outs.filter((n) => n === -1).length === 2 && outs[7] === -1 && outs[15] === -1, `two seconds of quiet puts one out: ${outs.join(',')}`);
  // A run step, or the frames of one, start the quiet over.
  q.reset();
  for (let i = 0; i < 7; i++) q.tick(250);
  check(q.tick(250, { running: true }) === 0, 'running is not quiet');
  let sum = 0;
  for (let i = 0; i < 7; i++) sum += q.tick(250);
  check(sum === 0 && q.tick(250) === -1, 'and the two seconds start again after it');
  q.reset();
  for (let i = 0; i < 7; i++) q.tick(250);
  q.step({ ran: true });
  sum = 0;
  for (let i = 0; i < 7; i++) sum += q.tick(250);
  check(sum === 0, 'a run step starts them again too');
  check(new FieldMeter().tick(60_000) === 0, 'no frame is longer than a quarter second');

  // A loud thing in earshot: a letter a second, and no quiet while it is near.
  const n = new FieldMeter();
  const near = [];
  for (let i = 0; i < 12; i++) near.push(n.tick(250, { sources: [{ id: 'cart', every: 1000 }] }));
  check(near.join('') === '000100010001', `a Squeaky Cart lights one a second: ${near.join('')}`);
  check(n.tick(250, { sources: [{ id: 'cart' }] }) === 0 && n.quietMs === 0, 'and nothing goes out beside it');
  // Out of earshot it is forgotten, so half a second near it twice is not a letter.
  const f = new FieldMeter();
  f.tick(250, { sources: [{ id: 'cart' }] }); f.tick(250, { sources: [{ id: 'cart' }] });
  f.tick(250);
  check(f.near.size === 0 && f.tick(250, { sources: [{ id: 'cart' }] }) === 0 && f.tick(250, { sources: [{ id: 'cart' }] }) === 0, 'walking away from it starts its second over');
  // Two of them are two letters a second, and a faster one keeps its own time.
  const two = new FieldMeter();
  let both = 0;
  for (let i = 0; i < 8; i++) both += two.tick(250, { sources: [{ id: 'cart' }, { id: 'shelver', every: 500 }] });
  check(both === 6, `a cart and a faster shelver for two seconds: 2 + 4 (${both})`);
});

// ---------------------------------------------------------------------------------------------
group('noise: a word of its own', (check) => {
  const def = { noise: { word: 'PANOPTICON', reset: 5, text: 'ANOMALY', line: 'ANOMALY REVIEWED.', colors: 'signal' } };
  const rec = noiseRecord(def, state(), evaluate);
  check(rec.max === 10 && rec.reset === 5 && rec.text === 'ANOMALY' && rec.line === 'ANOMALY REVIEWED.' && rec.colors === 'signal', JSON.stringify(rec));
  const old = noiseRecord({ noise: { word: 'SHHHHHHHHH' } }, state(), evaluate);
  check(old.reset === 0 && old.text === 'SHHHHHHHHH' && old.line === null && old.colors === null, 'the Library reads as it did');
  check(noiseRecord({ noise: { word: 'SHH', reset: 9 } }, state(), evaluate).reset === 2, 'a reset is never the whole word');
  const inks = (lit, colors) => Array.from({ length: 10 }, (_, i) => letterInk(i, lit, 10, colors));
  check(inks(10, 'signal').join() === [...Array(6).fill(WORD_INK.green), ...Array(3).fill(WORD_INK.amber), WORD_INK.last].join(), 'green, amber from the seventh, red at the last');
  check(inks(10, null).join() === [...Array(9).fill(WORD_INK.lit), WORD_INK.last].join() && inks(3, 'signal').slice(3).every((c) => c === WORD_INK.dark), 'white and then red, as shipped; a letter that is out is dark');
});

group('beams: the scan', (check) => {
  const line = { axis: 'x', from: 2, to: 6, span: [4, 7], period: 4000 };
  check(beamAt(line, 0) === 40 && beamAt(line, 1000) === 72 && beamAt(line, 2000) === 104 && beamAt(line, 3000) === 72 && beamAt(line, 4000) === 40, 'there and back in one period, at one speed');
  check(beamAt({ ...line, phase: 1000 }, 0) === 72 && beamAt(line, -1000) === 72, 'a phase starts it further on');
  check(beamHits(line, 1000, 72, 80) && beamHits(line, 1000, 77, 80) && !beamHits(line, 1000, 78, 80), 'five pixels either side');
  check(!beamHits(line, 1000, 72, 63) && beamHits(line, 1000, 72, 64) && beamHits(line, 1000, 72, 127) && !beamHits(line, 1000, 72, 128), 'and only along its own span');
  const flat = { axis: 'y', from: 2, to: 6, span: [0, 3], period: 4000 };
  check(beamHits(flat, 1000, 20, 72) && !beamHits(flat, 1000, 72, 72) && !beamHits(flat, 1000, 20, 90), 'a flat one sweeps the rows');
});

group('puddle: the shape and the verb', (check) => {
  const s = state();
  const def = { puddle: { low: [[4, 6]] } };
  check(!isPuddle(s) && isPuddle(state({}, { [PUDDLE_FLAG]: true })) && !isPuddle(null), 'the shape is a flag');
  check(isGap(def, 4, 6) && !isGap(def, 6, 4) && !isGap({}, 4, 6) && !isGap(null, 0, 0), 'a gap is a tile on the map\'s list');
  check(Math.abs(stepMs('puddle') / stepMs('walk') - 4 / 3) < 0.02, `three quarters of a walk (${stepMs('puddle')} ms a tile)`);
  check(!canPour(s), 'no verb without the node');
  s.party.members[0].nodes = ['puddle'];
  check(s.party.members[0].id === 'lucky' && canPour(s), 'Lucky with the node can pour');
});

group('chatter: talk that does not stop the player', (check) => {
  const said = [];
  let open = false, hushed = 0;
  const flags = state();
  const sets = [{ condition: 'flags.b', lines: [{ text: 'B' }] }, { gap: 500, lines: [{ text: '1' }, { text: '2' }] }, { lines: [] }];
  check(current(sets, evaluate, flags) === sets[1] && current([sets[2]], evaluate, flags) === null && current(null, evaluate, flags) === null, 'the first set whose condition holds, and never an empty one');
  const c = new Chatter(sets, { pick: (x) => current(x, evaluate, flags), say: (l) => { said.push(l.text); open = true; return new Promise(() => {}); }, isOpen: () => open, hush: () => { hushed++; open = false; } });
  c.update(16, false);
  check(said.length === 0, 'nobody talks over a cutscene');
  c.update(16, true); c.update(16, true);
  check(said.join() === '1', 'one line at a time');
  open = false;
  for (let i = 0; i < 4; i++) c.update(100, true);
  check(said.join() === '1', 'with a gap between them');
  for (let i = 0; i < 2; i++) c.update(100, true);
  open = false;
  for (let i = 0; i < 6; i++) c.update(100, true);
  check(said.join() === '1,2,1', `and round again: ${said.join()}`);
  flags.flags.b = true;
  c.update(16, true);
  check(hushed === 1 && said[said.length - 1] === 'B', 'the story moves on: the old set is cut off and the new one starts');
});

group('chatter: a talk that has to go on does not start over', (check) => {
  const said = [];
  let open = false;
  const run = (set, n) => {
    said.length = 0;
    const c = new Chatter([set], { pick: (x) => x[0], say: (l) => { said.push(l.text); open = true; return new Promise(() => {}); }, isOpen: () => open, hush: () => {} });
    for (let i = 0; said.length < n && i < 9999; i++) { open = false; c.update(100, true); }
    return [...said];
  };
  check(run({ gap: 0, from: 4, lines: [{ text: 'a' }, { text: 'b' }], tail: [{ text: 'c {n}' }, { text: 'd' }] }, 6).join() === 'a,b,c 4,d,c 5,d', `the tail goes round and counts: ${said.join()}`);
  // Chapter 5's puddle run is played under these boxes, so they never stop, and no two in a row of rooms are the same.
  const heard = ['ch05_hall', 'ch05_apartment'].flatMap((id) => run(JSON.parse(readFileSync(new URL(`../src/data/maps/${id}.json`, import.meta.url), 'utf8')).chatter[0], 40));
  check(heard.length === 80 && new Set(heard).size === 80, 'Diego and Phoenix never say the same line twice while Lucky is a puddle');
});

await groupAsync('van talk: a chatter set that is said once', async (check) => {
  // Van talk: a set with `once` is said through one time, ever.
  const st = state();
  const heard = [];
  let up = null;
  const talks = [{ once: 'flags.t1', gap: 100, lines: [{ text: 'a' }, { text: 'b' }] }, { once: 'flags.t2', rest: 300, gap: 100, lines: [{ text: 'c' }] }];
  const v = new Chatter(talks, { pick: (x) => current(x, evaluate, st), say: (l) => { heard.push(l.text); return new Promise((r) => { up = r; }); }, isOpen: () => !!up, hush: () => { up = null; }, done: (s) => { st.flags[s.once.slice(6)] = true; } });
  const shut = async () => { const r = up; up = null; r(); await Promise.resolve(); await Promise.resolve(); };
  v.update(100, true);
  check(heard.join() === 'a' && !st.flags.t1, 'a talk starts');
  await shut(); v.update(100, true); v.update(100, true);
  check(heard.join() === 'a,b' && !st.flags.t1, 'its flag waits for the last box to close');
  await shut(); v.update(100, true);
  check(st.flags.t1 === true, 'then it is said, for good');
  v.update(100, true); v.update(100, true);
  check(heard.join() === 'a,b', 'a breath before the next talk');
  v.update(100, true); v.update(100, true);
  check(heard.join() === 'a,b,c', 'then the next one');
  await shut(); v.update(100, true); v.update(100, true); v.update(100, true);
  check(st.flags.t2 === true && current(talks, evaluate, st) === null && heard.length === 3, 'and when they are all said the van is quiet');
});

group('deadline: the long clock, the hold and the floor', (check) => {
  check(Deadline.formatClock(45, true) === '00:00:45' && Deadline.formatClock(3725, true) === '01:02:05' && Deadline.formatClock(0, true) === '00:00:00', 'it reads in hours');
  const s = state();
  Deadline.start(s, { label: 'EMBARGO', seconds: 45, long: true, hold: 'box', floor: 20, onFloor: 'ch05_no' });
  check(Deadline.tag(s).text === 'EMBARGO: 00:00:45', Deadline.tag(s).text);
  let asked = 0;
  for (let i = 0; i < 8; i++) if (Deadline.tick(s, 250)) asked += 1;
  check(Math.abs(s.vars.deadlineLeft - 43) < 1e-6 && asked === 0, `it runs, and it never ticks out loud (${s.vars.deadlineLeft}, ${asked})`);
  Deadline.tick(s, 250, { busy: true });
  check(Math.abs(s.vars.deadlineLeft - 43) < 1e-6, 'a window holds it');
  let r = null; let n = 0; let at = 0;
  for (let i = 0; i < 400; i++) { const x = Deadline.tick(s, 250); if (x) { r = x; n += 1; at = i; } }
  check(r && r.floor === 'ch05_no' && n === 1 && s.vars.deadlineLeft === 20 && !s.vars.deadlineOut, `it stops at twenty, once: ${JSON.stringify(r)} ${n} ${at}`);
  Deadline.start(s, { label: 'EMBARGO', seconds: 15, hold: true, floor: null });
  check(Deadline.tag(s).text === 'EMBARGO: 00:00:15' && s.vars.deadlineFloor === undefined, 'a new number keeps what it is not told to change');
  Deadline.tick(s, 250);
  check(s.vars.deadlineLeft === 15, 'held is held');
  Deadline.start(s, { label: 'EMBARGO', seconds: 1, hold: false });
  for (let i = 0; i < 8; i++) r = Deadline.tick(s, 250) || r;
  check(r.out === true && s.vars.deadlineOut === true, 'let go, it runs out');
  Deadline.stop(s, 'LIFTED');
  check(!Deadline.KEYS.some((k) => !['deadlineLabel', 'deadlineValue', 'deadlineOut'].includes(k) && s.vars[k] !== undefined), JSON.stringify(s.vars));
});

group('the grievance: the by-laws and the row in Options', (check) => {
  VIOLATIONS.forEach((v, i) => {
    const right = PAGES.filter((_, p) => stampPage(i, p).ok);
    check(right.length === 1 && right[0].code === v.page, `${v.id}: one page fits`);
    PAGES.forEach((p, k) => { const r = stampPage(i, k); check(r.ok || (typeof r.says === 'string' && r.says.length > 3 && r.turn === null), `${v.id} on ${p.code}: an answer`); });
    const second = stampPage(i, 0, 1);
    check(PAGES[second.turn].code === v.page, `${v.id}: after two she turns the page`);
  });
  check(PAGES.length === 9 && CASES.length === 3 && CASES.filter((c) => c.precedent).length === 1, 'nine pages, three cards, one precedent');
  check(STAMPS * PAGES_PER_STAMP === 40 && COUNTS.length === STAMPS, 'forty pages');
  const settings = { values: { timing: 'normal', difficulty: 'normal', music: 5, sfx: 5, textSpeed: 'normal' } };
  const has = (st) => optionRows(settings, st).some((r) => r.label === 'NOTARIZE');
  check(!has(null) && !has(state()) && !has(state({}, { ch05_grievance: true })) && has(state({}, { ch05_grievance: true, embargo: true })), 'the row is there while the form is, and not after the embargo');
});

group('the lean: the clock and the walk', (check) => {
  const c = makeClock({ start: 'right' });
  const seen = [];
  for (let ms = 0; ms < LEAN_PERIOD * 2 + 500; ms += 100) { const ev = tickClock(c, 100); if (ev) seen.push(`${ev}@${ms + 100}:${c.down}`); }
  check(seen.join() === 'warn@10000:right,flip@12000:left,warn@22000:left,flip@24000:right', `a warning, then the turn: ${seen.join()}`);
  const stalled = makeClock();
  tickClock(stalled, 60000);
  check(stalled.ms === 100, 'a stalled tab does not turn the floor');
  const walk = stepMs('walk');
  check(leanStepMs('walk', 'left', 'left') === Math.round(walk / WALK_DOWN) && leanStepMs('walk', 'right', 'left') === Math.round(walk * 1.5) && leanStepMs('walk', 'up', 'left') === walk, 'half again as fast down, two thirds up, and across is across');
  check(['left', 'right', 'up', 'down'].every((d) => flipped(flipped(d)) === d && flipped(d) !== d), 'the other way is the other way');
});

group('the lean: what slides', (check) => {
  const room = (w) => (x, y) => x < 1 || x > w || y < 1 || y > 5;
  let r = slideAll([{ id: 'a', x: 1, y: 2 }, { id: 'b', x: 3, y: 2 }, { id: 'c', x: 2, y: 4 }], [], 'right', room(8));
  check(r.things.get('b').x === 8 && r.things.get('a').x === 7 && r.things.get('c').x === 8, 'to the wall, and against each other');
  r = slideAll([{ id: 'w', x: 1, y: 3, w: 2, h: 2 }], [], 'right', (x, y) => room(8)(x, y) || (x === 6 && y === 2));
  check(r.things.get('w').x === 4, `a wide thing stops for anything in either of its rows: ${r.things.get('w').x}`);
  r = slideAll([{ id: 'a', x: 1, y: 2 }], [{ id: 'player', x: 4, y: 2 }], 'right', room(8));
  check(r.people.get('player').x === 8 && r.things.get('a').x === 7, 'a person in the way goes ahead of it, and it stops against them');
  r = slideAll([{ id: 'a', x: 1, y: 2 }], [{ id: 'player', x: 4, y: 3 }], 'right', room(8));
  check(r.people.get('player').n === 0, 'nobody else is moved');
  r = slideAll([{ id: 'a', x: 8, y: 2 }], [{ id: 'player', x: 3, y: 2 }, { id: 'npc', x: 2, y: 2 }], 'left', room(8));
  check(r.people.get('npc').x === 1 && r.people.get('player').x === 2 && r.things.get('a').x === 3, `two people in the way: ${JSON.stringify([...r.people])}`);
  const there = slideAll([{ id: 'a', x: 8, y: 2 }], [], 'left', room(8)).things.get('a');
  check(there.x === 1 && slideAll([{ id: 'a', x: there.x, y: 2 }], [], 'right', room(8)).things.get('a').x === 8, 'there and back');
});

group('what the collision takes', (check) => {
  const s = state();
  const save = JSON.parse(readFileSync(path.join(DATA, '..', '..', 'tests', 'fixtures', 'ch06_start.json'), 'utf8'));
  s.fromJSON(save);
  const eq = gameData.equipment;
  s.party.equip('lucky', 'red_strat'); // not theirs, and nothing here reads whose hand it is in
  s.party.equip('lucky', 'thrift_telecaster');
  s.party.equip('lucky', 'sticker_slime');
  s.party.equip('diego', 'smoker_cab');
  s.party.equip('sticky', 'band_sticker');
  s.party.equip('lucky', 'slime_sunglasses');
  s.inventory.remove('slime_sunglasses', 1);
  for (const id of ['denim_vest', 'pbass_copy', 'brians_strat', 'pedalboard_2000', 'pizza_slice']) s.inventory.add(id, 1);
  const before = s.party.toJSON();
  const gone = applyCollision(s);
  const on = (id) => s.party.get(id).equip;
  check(on('lucky').instrument === null && isEmptied(s, s.party.get('lucky'), 'instrument') && EMPTIED === '—', "Lucky's slot is empty, and it says so with the long dash");
  check(on('phoenix').instrument === 'synth' && !isEmptied(s, s.party.get('phoenix'), 'instrument'), 'Phoenix has the synth');
  check(on('diego').instrument === before[2].equip.instrument && on('sticky').instrument === before[3].equip.instrument, "Diego's Strat and Sticky's sticks stay");
  check(on('diego').rig === null && isEmptied(s, s.party.get('diego'), 'rig'), 'every rig goes');
  check(on('lucky').wear === 'slime_sunglasses' && on('phoenix').wear === 'black_turtleneck' && on('diego').wear === 'black_turtleneck', 'what somebody has on stays on');
  check(on('lucky').sticker === null && s.inventory.has('sticker_slime') && on('sticky').sticker === 'band_sticker', 'a sticker on a lost instrument is back on the sheet; the others stay where they are');
  const left = s.inventory.toJSON().map((e) => e.id);
  check(!left.some((id) => eq[id] && ['wear', 'rig'].includes(eq[id].slot)), `no wear and no rig in the bag: ${left.filter((id) => eq[id]).join()}`);
  check(!left.includes('pbass_copy') && left.includes('brians_strat') === !(eq.brians_strat.who || []).some((w) => ['lucky', 'phoenix'].includes(w)), 'their spare instruments go too');
  check(!left.includes('folding_table') && gone.includes('folding_table'), 'the Folding Table goes');
  const keys = save.inventory.map((e) => e.id).filter((id) => !eq[id] && id !== 'folding_table');
  check(keys.every((id) => left.includes(id)) && left.includes('pizza_slice') && left.includes('pothole_invoice'), 'every other key item and everything to eat stays');
  check(s.money === save.money && s.party.get('lucky').chops === 11 && s.party.get('lucky').nodes.join() === 'long_leg,puddle' && s.words.length === save.words.length, 'the money is not this scene, and nobody forgets anything');
  check(s.party.members.every((m) => m.hp <= s.party.stats(m.id).maxHp && m.amp <= s.party.stats(m.id).maxAmp), 'nobody has more than they can hold');
  check(applyCollision(s).filter((id) => id !== 'synth').length === 0 && on('phoenix').instrument === 'synth', 'and twice takes nothing more');
  const bare = state();
  bare.inventory.fromJSON([]);
  applyCollision(bare);
  check(bare.party.get('lucky').equip.instrument === null, 'an empty bag is no trouble');
});

group('EQUIP: OPTIMIZE', (check) => {
  /** A band with nothing in the bag but `bag`; `on` is `{ lucky: { wear: 'hoodie' } }`. */
  const dressed = (ids, on = {}, bag = {}) => {
    const s = new GameState(gameData, null).newGame();
    for (const id of ids) s.party.add(id);
    s.party.members = ids.map((id) => s.party.get(id));
    for (const e of s.inventory.toJSON()) s.inventory.remove(e.id, e.qty);
    for (const m of s.party.members) Object.assign(m.equip, { rig: null, wear: null, sticker: null }, on[m.id] || {});
    for (const [id, n] of Object.entries(bag)) s.inventory.add(id, n);
    return s;
  };
  const wears = (s, id) => s.party.get(id).equip;
  const all = (s) => { const plan = optimizePlan(s, optimizable(s)); applyOptimize(s, plan); return plan; };
  const pieces = (s) => [...s.party.members.flatMap((m) => Object.values(m.equip).filter(Boolean)), ...s.inventory.toJSON().flatMap((e) => Array(e.qty).fill(e.id))].sort().join();

  let s = dressed(['lucky', 'phoenix'], { lucky: { instrument: 'beatup_guitar' } }, { thrift_telecaster: 1, left_behind_offset: 1, pbass_copy: 1, feed_trough_cab: 1, denim_vest: 1, band_sticker: 1 });
  const before = pieces(s);
  const one = optimizePlan(s, [s.party.get('lucky')]);
  check(wears(s, 'lucky').instrument === 'beatup_guitar' && s.inventory.count('thrift_telecaster') === 1, 'planning changes nothing');
  applyOptimize(s, one);
  check(wears(s, 'lucky').instrument === 'left_behind_offset' && wears(s, 'lucky').rig === 'feed_trough_cab' && wears(s, 'lucky').wear === 'denim_vest', 'one member gets the best guitar, the cab and the vest');
  check(wears(s, 'phoenix').instrument === 'trash_bag', 'and nobody else is touched');
  check(wears(s, 'lucky').sticker === null && s.inventory.count('band_sticker') === 1, 'stickers stay in the bag');
  check(pieces(s) === before && s.inventory.count('beatup_guitar') === 1, 'no piece is made or lost, and the old guitar is in the bag');
  check(optimizePlan(s, [s.party.get('lucky')]).length === 0, 'a second time there is nothing to do');

  s = dressed(['lucky', 'phoenix'], { lucky: { wear: 'work_gloves' }, phoenix: { wear: 'hoodie' } }, { price_tag_jacket: 1 });
  all(s);
  check(wears(s, 'lucky').wear === 'price_tag_jacket' && wears(s, 'phoenix').wear === 'work_gloves' && s.inventory.count('hoodie') === 1, 'what Lucky hands back goes to Phoenix');
  s = dressed(['phoenix', 'lucky'], { lucky: { wear: 'work_gloves' }, phoenix: { wear: 'hoodie' } }, { price_tag_jacket: 1, ironed_shirt: 1 });
  s.party.get('phoenix').equip.wear = 'ironed_shirt'; s.inventory.remove('ironed_shirt', 1); s.inventory.add('hoodie', 1);
  s.inventory.add('festival_lanyard', 1);
  all(s);
  check(wears(s, 'phoenix').wear === 'ironed_shirt' && wears(s, 'lucky').wear === 'festival_lanyard', 'nobody is stripped of something better');

  s = dressed(['lucky'], {}, { fried_pedalboard: 1 });
  check(optimizePlan(s, s.party.members).length === 0, 'a piece with a catch is the player\'s own call');
  s = dressed(['lucky'], { lucky: { wear: 'slime_sunglasses' } }, { denim_vest: 1 });
  check(optimizePlan(s, s.party.members).length === 0, 'a tie keeps what is on');
  s = dressed(['lucky', 'phoenix'], { phoenix: { wear: 'black_turtleneck' } }, { ironed_shirt: 2 });
  all(s);
  check(wears(s, 'phoenix').wear === 'black_turtleneck' && wears(s, 'lucky').wear === 'ironed_shirt', 'a locked piece stays on');
  s = dressed(['lucky', 'warner', 'shannon'], { warner: {} }, { price_tag_jacket: 3 });
  all(s);
  check(wears(s, 'warner').wear === null && wears(s, 'shannon').wear === null, 'the whole band\'s OPTIMIZE gives a guest nothing to walk off with');
  check(optimizePlan(s, [s.party.get('shannon')]).length === 0, 'and Shannon brought her own');

  s = dressed(['lucky'], {}, { feed_trough_cab: 1 });
  s.vars.board = { lucky: [null, 1, null] };
  check(optimizePlan(s, s.party.members).length === 0, 'a cab does not unplug a pedalboard');
  s.vars.board = { lucky: [null, null, null] };
  check(optimizePlan(s, s.party.members).length === 1, 'an empty board is no reason to go without');
});

group('DISC 2 on a save row', (check) => {
  const mem = new Map();
  const storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
  const s = new GameState(gameData, storage).newGame();
  services.data = { ...gameData, maps: { m: { name: 'An asteroid' } } };
  s.map = 'm'; s.chapter = 6;
  s.save(1);
  s.flags.disc2 = true;
  s.save(2);
  const rows = slotRows(s);
  check(/^PAGE 1 {2}CH6 /.test(rows[0].label) && /^DISC 2 {2}CH6 /.test(rows[1].label), `${rows[0].label} | ${rows[1].label}`);
  check(rows[0].label.length === rows[1].label.length && rows[0].label.slice(6) === rows[1].label.slice(6), 'the same six columns');
  check(/^An asteroid/.test(rows[0].hint) && /^PAGE 2: An asteroid/.test(rows[1].hint), `the hint keeps the page: ${rows[1].hint}`);
  check(/^PAGE 3/.test(rows[2].label), 'an unsigned page is on neither disc');
  services.data = null;
});

group('dialogue: which end of the screen', (check) => {
  const at = (id, y, h = 24) => ({ id, x: 128, y, displayHeight: h, visible: true, alpha: 1 });
  const runner = (entities, extra = {}) => Object.assign(Object.create(EventRunner.prototype), {
    place: 'bottom',
    explore: { cameras: { main: { scrollX: 0, scrollY: 0, width: 256, height: 224 } }, entities: new Map(entities.map((e) => [e.id, e])), followers: [], ...extra },
  });
  check(runner([at('player', 100), at('diego', 110)]).placeFor('diego') === 'bottom', 'nobody is under the box: it stays low');
  const low = runner([at('player', 200), at('diego', 200)]);
  check(low.placeFor('diego') === 'top', 'the speaker is under the box: it goes up');
  check(low.placeFor(null) === 'top', 'and it stays up for the narrator');
  low.explore.entities.get('player').y = 110;
  low.explore.entities.get('diego').y = 110;
  check(low.placeFor('diego') === 'top', 'neither end hides anybody: it does not move');
  low.explore.entities.get('diego').y = 70;
  check(low.placeFor('diego') === 'bottom', 'the speaker is under the upper box: it comes down');
  low.place = 'top';
  low.explore.cameras.main.scrollY = 400;
  check(low.placeFor('diego') === 'bottom', 'the camera has left everybody: the box goes back down');
  check(runner([at('player', 200)], { noiseRec: () => ({}) }).placeFor('lucky') === 'bottom', "a listening room's letters keep the top");
  check(runner([Object.assign(at('player', 200), { visible: false })]).placeFor('lucky') === 'bottom', 'nobody hides from an invisible player');
});

group('the LEDGER sheet: on the clipboard from the day there is a clipboard', (check) => {
  const st = new GameState(gameData, null).newGame();
  const start = st.money;
  check(ledgerPage(st).held === false && tabsPage(st, { chapters: 12 }).any === false, 'no agreement, no clipboard: the ledger is kept but not shown');
  st.inventory.add('band_agreement', 1);
  st.addMoney(40, 'SHOWS');
  st.spendMoney(6, 'THE TOLL');
  const page = tabsPage(st, { chapters: 12 });
  check(page.any === true && page.tabs.length === 0 && page.found === 0 && page.ledger.held === true, 'the agreement is dropped: the ledger alone puts the clipboard on the menu');
  check(page.ledger.lines.map((l) => l.t).join() === 'ON HAND,SHOWS,THE TOLL', `the lines are oldest first: ${page.ledger.lines.map((l) => l.t)}`);
  check(page.ledger.gross === start + 40 && page.ledger.spent === 6 && page.ledger.net === st.money && page.ledger.gross - page.ledger.spent === page.ledger.net, 'GROSS less GONE is NET, and NET is the money in hand');
  page.ledger.lines[0].a = 999;
  check(st.vars.ledger[0].a === start, 'the page is a copy: it cannot write on the ledger');
  check(dollars(65, true) === '+$65' && dollars(-6, true) === '-$6' && dollars(0) === '$0' && dollars(12) === '$12', 'amounts are written the way the game writes money');
});

group('the zine: an issue a chapter, a review for every act the band has met', (check) => {
  const zine = readJson('zine.json');
  const enemies = readJson('enemies.json');
  const st = new GameState(gameData, null).newGame();
  check(st.vars.zine.since === 1 && zinePage(st, zine, enemies).any === false, 'a new game keeps the record from Chapter 1, and holds no issue yet');
  check(noteShow(st, zine, { encounterId: 'ep0_street_goose', enemies: ['goose', 'goose'], result: 'win' }) === null && st.vars.zine.fought.goose === true, 'a street fight is not a gig, and the goose has been met');
  check(gradeShow({ result: 'win', down: 0, cuesHit: 3, cuesMissed: 1 }) === 'great' && gradeShow({ result: 'win', down: 1 }) === 'fine' && gradeShow({ result: 'win', down: 0, cuesHit: 1, cuesMissed: 4 }) === 'fine', 'great is nobody down and more cues hit than missed; fine is the rest');
  check(gradeShow({ result: 'win', down: 2 }) === 'rough' && gradeShow({ result: 'lose' }) === 'rough', 'rough is two down, or a loss');
  check(noteShow(st, zine, { encounterId: 'ep0_zerkel', enemies: ['folded_arms'], result: 'win', down: 2 }) === 'rough', 'a gig is graded');
  noteShow(st, zine, { encounterId: 'ep0_zerkel', enemies: [], result: 'win', down: 0 });
  check(st.vars.zine.shows.ep0_zerkel === 'great', 'and the last time through is the one in print');
  check(zinePage(st, zine, enemies).any === false, 'the issue has not come yet');
  st.set('flags.ch1Complete', true);
  const page = zinePage(st, zine, enemies);
  const one = page.issues[0];
  check(page.any && page.masthead === 'Δ TRANSMISSION' && page.issues.length === 1 && one.n === 1, 'Issue 1 of Δ TRANSMISSION comes when Chapter 1 is finished');
  check(one.reviews.map((r) => r.id).join() === 'goose,folded_arms' && one.reviews[0].name === 'CANADA GOOSE' && one.reviews[0].text === zine.issues[0].reviews.goose, 'it reviews the acts the band met, and nobody else');
  check(one.shows.length === 1 && one.shows[0].name === 'ZERKEL PIT PUNX FEST' && one.shows[0].grade === 'great' && one.shows[0].text === zine.issues[0].shows[0].great, 'and the gig it played, at the grade it earned');
  const back = new GameState(gameData, null).fromJSON(JSON.parse(JSON.stringify(st.toJSON())));
  check(back.vars.zine.fought.goose === true && back.vars.zine.shows.ep0_zerkel === 'great' && back.vars.zine !== st.vars.zine, 'the record rides in the save');
  // A save from before the zine: the chapter it finished has no record, so the issue prints everything.
  const old = new GameState(gameData, null).fromJSON({ ...JSON.parse(JSON.stringify(st.toJSON())), chapter: 2, vars: {} });
  const oldOne = zinePage(old, zine, enemies).issues[0];
  check(noteShow(st, zine, { encounterId: 'ch06_sludge_duel', enemies: ['kurt'], result: 'lose', down: 0 }) === 'great' && noteShow(st, zine, { encounterId: 'ch06_sludge_duel', enemies: ['kurt'], result: 'lose', down: 3 }) === 'rough', 'a show nobody can win is graded on how the band held up');
  check(old.vars.zine.since === 2 && oldOne.reviews.length === Object.keys(zine.issues[0].reviews).length && oldOne.shows.length === 2 && oldOne.shows.every((s) => s.grade === 'fine'), 'an old save gets the whole back issue, every show fine');
});

group('the counters: the ledger, Phoenix\'s count, the riff the player leans on', (check) => {
  const sum = (st) => st.vars.ledger.reduce((n, l) => n + l.a, 0);
  const st = new GameState(gameData, null).newGame();
  const start = st.money;
  check(st.vars.stats.since === 1, 'a new game counts from Chapter 1');
  check(st.vars.stats.earned === start && sum(st) === start, 'what the band starts with is the first line');
  st.addMoney(40, 'shows');
  st.addMoney(25, 'SHOWS');
  check(st.vars.ledger[st.vars.ledger.length - 1].a === 65, 'two takes in a row from the same place are one line');
  check(st.spendMoney(30, 'SHOPS') === true && st.spendMoney(9999, 'SHOPS') === false, 'a spend it cannot cover is refused');
  st.addMoney(-9999, 'AUTOPAY');
  check(st.money === 0, 'a debit stops at zero');
  check(sum(st) === 0 && st.vars.stats.earned - st.vars.stats.spent === 0, 'the ledger adds up to the money in hand: broke');
  check(st.vars.stats.spent === start + 65, 'a debit the band could not cover is written at what it had');
  const t = ledgerTotals(st);
  check(t.gross === start + 65 && t.net === 0, 'GROSS is everything earned, NET is what is left');
  st.addMoney(0, 'NOTHING');
  check(!st.vars.ledger.some((l) => l.t === 'NOTHING'), 'nothing moved, nothing written');

  check(st.noteLine('phoenix', 'My brain thinks we are lost.') === 1, 'Phoenix says it: one');
  st.noteLine('phoenix', 'my brain thinks so. My brain thinks so twice.');
  st.noteLine('lucky', 'My brain thinks nothing.');
  st.noteLine('phoenix', 'I think so.');
  check(st.vars.stats.brainThinks === 2, 'a line counts once, only Phoenix counts, and "I think" does not');

  check(favoriteRiff(st) === null, 'no riff yet');
  st.stat('riffs.power_chord', 2);
  st.stat('riffs.feedback');
  st.stat('cuesMissed', 3);
  check(favoriteRiff(st) === 'power_chord' && st.vars.stats.cuesMissed === 3, 'the riff the player leans on');

  const saved = JSON.parse(JSON.stringify(st.toJSON()));
  const back = new GameState(gameData, null).fromJSON(saved);
  check(back.vars.stats.brainThinks === 2 && back.vars.stats.riffs.power_chord === 2 && back.vars.ledger.length === st.vars.ledger.length, 'the counters ride in the save');
  back.addMoney(5, 'FOUND');
  check(saved.vars.stats.earned === st.vars.stats.earned, 'a loaded game does not write into the object it came from');

  const old = JSON.parse(JSON.stringify(st.toJSON()));
  delete old.vars.stats; delete old.vars.ledger;
  old.money = 12; old.chapter = 4;
  const late = new GameState(gameData, null).fromJSON(old);
  check(late.vars.stats.since === 4 && late.vars.stats.earned === 12 && late.vars.ledger[0].t === 'ON HAND', 'a save from before the counters starts where it is, with what it holds');

  const long = new GameState(gameData, null).newGame();
  for (let i = 0; i < LEDGER_MAX * 3; i++) long.addMoney(i % 2 ? 3 : -1, `LINE ${i}`);
  check(long.vars.ledger.length <= LEDGER_MAX, 'a long ledger folds its oldest lines');
  check(long.vars.ledger.some((l) => LEDGER_EARLIER.includes(l.t)), 'into EARLIER');
  check(sum(long) === long.money, 'and still adds up');
});

group('the band photo', (check) => {
  const data = { ...gameData, photos: readJson('photos.json') };
  const st = state();
  check(Object.keys(st.vars.photos).length === 0 && latestPhoto(st.vars.photos, data) === null, 'a new game has no photo');
  if (!st.party.has('phoenix')) st.party.add('phoenix');
  const ph = st.party.members.find((m) => m.id === 'phoenix');
  ph.equip.wear = 'hoodie';
  const one = takePhoto(st, data, 1);
  check(one && one.chapter === 1 && one.who.map((w) => w.id).join() === 'lucky,phoenix' && one.dog === true, 'Chapter 1: Lucky, Phoenix and the dog');
  check(one.who[1].equip.wear === 'hoodie' && !one.who[0].equip.wear, 'in what they had on');
  ph.equip.wear = null;
  check(photoOf(st.vars.photos, data, 1).who[1].equip.wear === 'hoodie', 'and the photo does not change when they change');
  check(photoOf(st.vars.photos, data, 2) === null, 'no photo of a chapter that has not ended');
  check(takePhoto(st, data, 99) === null, 'or of one nobody wrote');

  const back = new GameState(gameData, null).fromJSON(JSON.parse(JSON.stringify(st.toJSON())));
  check(photoOf(back.vars.photos, data, 1).who[1].equip.wear === 'hoodie', 'it is in the save');

  const old = state({}, { ch1Complete: true, ch2Complete: true, ch3Complete: true });
  check(ensurePhotos(old, data).join() === '1,2,3', 'a save from before the photos has one for every chapter it finished');
  const three = latestPhoto(old.vars.photos, data);
  check(three.chapter === 3 && three.who.length === 4 && three.who.every((w) => !Object.keys(w.equip).length), 'the newest is Chapter 3, four of them, nothing on');
  const six = photoOf({ ch6: { wear: { phoenix: { wear: 'hoodie' } } } }, data, 6);
  check(six.who[1].sheet === 'phoenix_puddle' && !six.who[1].equip.wear && six.who[0].sheet === 'lucky_resolve', 'Chapter 6: Phoenix is a puddle and wears nothing');

  const raw = { flags: { ch1Complete: true, ch2Complete: true }, vars: { photos: { ch1: { wear: { lucky: { wear: 'x' } } } } } };
  const peek = peekPhotos(raw);
  check(peek.ch1.wear.lucky.wear === 'x' && peek.ch2 && !peek.ch3, 'a page that is peeked at shows what it holds and what its flags say');
  check(new Set(data.photos.photos.map((p) => p.by)).size === data.photos.photos.length && data.photos.photos.every((p) => p.by && p.by.length <= 32 && !/lucky|phoenix|diego|sticky|bajonka|mom/i.test(p.by)), 'every photo is taken by a different stranger, never the band');
  for (const p of data.photos.photos) check(p.caption.length <= 16 && p.who.length >= 1 && p.who.length <= 5, `photo ${p.chapter}: a caption that fits and five people at most`);
});

group('crate digging', (check) => {
  const data = { ...gameData, crates: readJson('crates.json') };
  const st = state();
  check(Object.keys(st.vars.crates).length === 0 && crateCount(st).seen === 0, 'a new game has flipped through nothing');
  check(crateView(st, data, 'nowhere') === null, 'a bin that is not there is not there');
  const bin = crateView(st, data, 'ch1');
  check(bin.name === 'DOLLAR BIN' && bin.records.length === 4 && bin.records.filter((r) => r.keeper).length === 1, 'the dollar bin: four records, one worth having');
  sawRecords(st, data, 'ch1', ['denim_boys', 'denim_boys', 'not_a_record']);
  check(st.vars.crates.ch1.seen.join() === 'denim_boys', 'a record flipped past is remembered once, and only if it is in the bin');
  check(keepRecord(st, data, 'ch1', 'denim_boys') === null && !st.vars.crates.ch1.kept, 'a record that is not worth having stays');
  const got = keepRecord(st, data, 'ch1', 'tape_ch1');
  check(got && got.item === 'mixtape' && st.vars.crates.ch1.kept === true, 'the keeper comes out and is worth a tape');
  check(keepRecord(st, data, 'ch1', 'tape_ch1') === null, 'it comes out once');
  check(crateView(st, data, 'ch1').records.length === 3 && !crateView(st, data, 'ch1').records.some((r) => r.keeper), 'and the bin is one record shorter');
  check(crateCount(st).seen === 1 && crateCount(st).kept === 1, 'the count: one flipped past, one kept');
  const old = state(); delete old.vars.crates; ensureCrateVars(old);
  check(typeof old.vars.crates === 'object', 'a save from before the bins gets an empty one');
});

group('the setlist', (check) => {
  const data = { ...gameData, setlist: readJson('setlist.json') };
  const st = state();
  check(Object.keys(st.vars.setlist).length === 0 && setlistOf(st.vars, data, 'ch02_monsters').length === 0, 'a new game has no plate, and a fight with no plate plays no songs');
  check(plateFor(data, 'nowhere') === null && writeSetlist(st, data, 'nowhere', []) === null, 'a fight that is not a gig has no plate');
  const barn = plateFor(data, 'ch02_monsters');
  check(barn.count === 3 && barn.opener === 'monsters' && barn.songs.length === 3, 'the Barn: three songs, and Monsters opens');
  check(defaultOrder(barn).join() === 'monsters,inflation,vermis', 'the plate nobody orders is the songs as offered, the opener first');
  check(validOrder(barn, ['monsters', 'vermis', 'inflation']) && !validOrder(barn, ['vermis', 'monsters', 'inflation']), 'the opener stays first');
  check(!validOrder(barn, ['monsters', 'monsters', 'vermis']) && !validOrder(barn, ['monsters', 'vermis']) && !validOrder(barn, ['monsters', 'vermis', 'spud']), 'a song goes on once, the plate is full, and the band has to have the song');
  check(writeSetlist(st, data, 'ch02_monsters', ['monsters', 'vermis', 'inflation']).join() === 'monsters,vermis,inflation' && st.vars.setlist.ch02_monsters.join() === 'monsters,vermis,inflation', 'an order that fits is written');
  check(writeSetlist(st, data, 'ep0_palmers_set', ['spud']).join() === 'monsters,inflation,vermis', 'an order that does not fit is the default one');
  const songs = setlistOf(st.vars, data, 'ch02_monsters');
  check(songs.map((s) => s.id).join() === 'monsters,vermis,inflation' && songs[1].effect.amp === 3 && songs[2].effect.toon === 10, 'the fight gets the songs in order, each with what it does');
  check(songOfRound(songs, 1).id === 'monsters' && songOfRound(songs, 3).id === 'inflation' && songOfRound(songs, 4) === null, 'a round is a song, and after the last one the rounds are plain');
  const main = plateFor(data, 'ch04_great_big_thing');
  check(main.count === 4 && main.songs.length === 6 && !main.songs.some((s) => /sky/i.test(s.title)), 'the Main Stage: four of six, and They Came from the Sky! is on no plate');
  const old = state(); delete old.vars.setlist;
  check(setlistOf(old.vars, data, 'ch02_monsters').length === 0, 'a save from before the plates plays plain');
});

group('the longbox', (check) => {
  const data = { ...gameData, longbox: readJson('longbox.json') };
  const st = state();
  check(!longboxPage(st, data).any && longboxPage(st, data).issues.length === 0 && longboxPage(st, data).total === 9, 'a new game has an empty box, and nine issues are drawn');
  st.flags.ch1Complete = true;
  check(longboxPage(st, data).issues.map((i) => i.issue).join() === '1' && longboxPage(st, data).issues[0].title === 'COAGULATION', 'Chapter 1 ends and Issue 1 is in the box');
  st.flags.ch3Complete = true;
  check(longboxPage(st, data).issues.map((i) => i.issue).join() === '1,3', 'an issue is in the box by its own chapter, in order');
  for (const n of [2, 4, 5, 6, 7, 8, 9]) st.flags[`ch${n}Complete`] = true;
  check(longboxPage(st, data).issues.map((i) => i.cover).join() === 'longbox_1,longbox_2,longbox_3,longbox_4,longbox_5,longbox_6,longbox_7,longbox_8,longbox_9', 'nine chapters, nine covers, and none for a chapter that is not drawn');
  check(longboxPage(state(), {}).any === false, 'no data, no box');
});

group('the lyric sheet', (check) => {
  const data = { ...gameData, lyrics: readJson('lyrics.json') };
  const st = state();
  check(Object.keys(st.vars.lyrics).length === 0 && !lyricsPage(st, data).any, 'a new game has no lines and no page');
  check(lyricChoices(data, 1).map((l) => l.index).join() === '0,1,2', 'Chapter 1 offers its three');
  check(lyricChoices(data, 99).length === 0 && writeLyric(st, data, 99, 0) === null, 'a chapter nobody wrote offers nothing');
  check(writeLyric(st, data, 1, 2).text === 'This is what friendship gets you.' && st.vars.lyrics.ch1 === 2, 'Lucky writes one down');
  check(writeLyric(st, data, 1, 7) === null && st.vars.lyrics.ch1 === 2, 'a line that is not there is not written');
  const held = data.lyrics.chapters.flatMap((c) => c.lines.map((l, i) => ({ c: c.chapter, i, l }))).filter((x) => x.l.held);
  for (const h of held) {
    check(!lyricChoices(data, h.c).some((l) => l.index === h.i), `Chapter ${h.c}: a held line is not offered`);
    check(writeLyric(st, data, h.c, h.i) === null && lyricOf(st, data, h.c) === null, 'and cannot be written');
  }
  writeLyric(st, data, 3, 0);
  const page = lyricsPage(st, data);
  check(page.any && page.rows.map((r) => r.chapter).join() === '1,2,3', 'the page runs to the last chapter with a line');
  check(page.rows[1].text === '' && page.rows[2].text === 'DESTRUCTION!', 'a chapter that went by is an empty row');
  const bleep = data.lyrics.chapters.flatMap((c) => c.lines.map((l, i) => ({ c: c.chapter, i, l }))).find((x) => x.l.bleep);
  check(!!bleep && writeLyric(st, data, bleep.c, bleep.i).bleep === true && lyricsPage(st, data).rows.find((r) => r.chapter === bleep.c).bleep, 'a bleeped line is marked for the black bar');
  const back = new GameState(gameData, null).fromJSON(JSON.parse(JSON.stringify(st.toJSON())));
  check(lyricOf(back, data, 1).index === 2 && lyricOf(back, data, 3).index === 0, 'the lines are in the save');
  const old = new GameState(gameData, null).fromJSON({ ...JSON.parse(JSON.stringify(st.toJSON())), vars: {} });
  check(old.vars.lyrics && !lyricsPage(old, data).any, 'a save from before the sheet has an empty one');
  for (const c of data.lyrics.chapters) {
    check(c.lines.length === 3 && c.lines.every((l) => typeof l.text === 'string' && l.text.length > 0), `Chapter ${c.chapter}: three lines`);
    check(c.lines.every((l) => l.text.split(' ').every((w) => w.length <= 36)), `Chapter ${c.chapter}: every word fits across the page`);
    check(lyricChoices(data, c.chapter).length >= 2, `Chapter ${c.chapter}: at least two to pick from`);
  }
});

// ---------------------------------------------------------------------------------------------
const terms = { terms: readJson('terms.json'), riffs: readJson('riffs.json') };

group('terms: the bank', (check) => {
  const s = state();
  check(bankOf(s.vars, terms).length === 0 && learnClause(s.vars, terms, 'void_where') && !learnClause(s.vars, terms, 'void_where') && !learnClause(s.vars, terms, 'nope'), 'a clause is read once');
  const c = clauseOf(terms, 'void_where');
  check(c.words === 5 && c.breath === 3 && c.pow === 110 && c.tiles === 7, `the words are every other number (${JSON.stringify(c)})`);
  const long = clauseOf(terms, 'resemblance');
  check(long.words === 11 && long.breath === 6 && long.pow === 182 && long.tiles === 18, 'the longest one is two tiles past the edge of the screen');
  for (const id of Object.keys(terms.terms.clauses)) { const q = clauseOf(terms, id); check(twoRows(q.text).every((r) => r.length * 6 <= q.tiles * 16), `${id} fits on its own bridge`); }
  check(pastDue(s, terms).length === 0, 'nothing is past due on a new game');
  s.set('flags.tollClipped', true);
  check(pastDue(s, terms).join() === 'violators', 'the toll booth remembers');
});

group('terms: [Shout] on the map', (check) => {
  const map = { id: 'm', gaps: [{ id: 'g', y: 3, x0: 5, x1: 14 }] };
  const s = state();
  check(!canShout(s), 'not before the drone');
  s.set('flags.ch07_termsOn', true);
  check(canShout(s), 'after it, Lucky can');
  learnClause(s.vars, terms, 'void_where');
  check(shoutAt(s, map, 4, 3, 'up') === null && shoutAt(s, map, 4, 2, 'right') === null && shoutAt(s, map, 3, 3, 'right') === null, 'only along the gap, from its edge');
  const a = shoutAt(s, map, 4, 3, 'right');
  check(a.room === 10 && a.x === 5 && a.dir === 1, 'all of it is open');
  const c = clauseOf(terms, 'void_where');
  const b = layClause(s, map, a, c);
  check(b.x === 5 && b.n === 7 && isCovered(s, map, 11, 3) && !isCovered(s, map, 12, 3) && isOpenGap(s, map, 12, 3), 'seven tiles are floor and the eighth is not');
  check(shoutAt(s, map, 10, 3, 'right') === null, 'not from the middle of a pier');
  const e = shoutAt(s, map, 11, 3, 'right');
  const b2 = layClause(s, map, e, c);
  check(e.room === 3 && b2.x === 12 && b2.n === 3 && blocksOf(s, map).length === 2 && shoutAt(s, map, 14, 3, 'right') === null, 'the second reaches the other side, and the rest of it breaks off');
  const w = state({ }, { ch07_termsOn: true });
  const back = layClause(w, map, shoutAt(w, map, 15, 3, 'left'), c);
  check(back.x === 8 && back.n === 7 && back.dir === -1, 'westward it lies against the east edge');
  const d = state({ }, { ch07_termsOn: true });
  check(shoutAt(d, map, 4, 3, 'right', (x) => x === 7).room === 2 && shoutAt(d, map, 4, 3, 'right', (x) => x === 5) === null, 'a drone in the way is where it stops');
  const copy = JSON.parse(JSON.stringify(s.vars.clauses));
  check(copy.m.g.length === 2, 'the blocks are in the save');
});

group('terms: Breath on the map', (check) => {
  const s = state();
  const L = s.party.get('lucky');
  L.nodes = [];
  check(breathNow(L, terms.riffs) === 10, 'null is full');
  setBreath(L, terms.riffs, 2);
  learnClause(s.vars, terms, 'void_where');
  check(shoutRows(s, terms, L)[0].reason === 'Needs 3 Breath. Stand still.', 'a clause that costs too much says what to do');
  const clock = new BreathClock();
  check(!clock.tick(600, true, L, terms.riffs) && !clock.tick(300, false, L, terms.riffs) && !clock.tick(600, true, L, terms.riffs) && L.breath === 2, 'walking starts the second again');
  check(clock.tick(500, true, L, terms.riffs) && L.breath === 3, 'a second of standing still is a point');
  for (let i = 0; i < 20; i++) clock.tick(1000, true, L, terms.riffs);
  check(L.breath === null, 'up to full, and then it is null again');
});

group('terms: the field says which way to walk, a bridge at a time', (check) => {
  const maps = Object.fromEntries(readdirSync(path.join(DATA, 'maps')).map((f) => [f.replace('.json', ''), { ...readJson(path.join('maps', f)), id: f.replace('.json', '') }]));
  const map = maps.ch07_field;
  const s = new GameState(gameData, null).newGame();
  s.map = 'ch07_field';
  for (const f of ['termsOn', 'saved', 'cartridge', 'across', 'list']) s.set(`flags.ch07_${f}`, true);
  const next = () => nextFor(map, s);
  check(/cross east, go up/.test(next().hint) && next().at.join() === '36,4', `the neck, by the way there (${next().hint})`);
  s.vars.clauses = { ch07_field: { north: [{ id: 'resemblance', x: 26, n: 10, dir: 1 }] } };
  check(next().at.join() === '20,4', `then the neck itself (${next().hint})`);
  s.flags.ch07_neck = true;
  check(next().at.join() === '13,15', `the circle: the edge to shout from (${next().hint})`);
  s.vars.clauses.ch07_field.home_w = [{ id: 'void_where', x: 7, n: 6, dir: -1 }];
  check(next().at.join() === '1,14', `then the lane (${next().hint})`);
  for (const [id, m] of Object.entries(maps)) for (const e of m.next || []) if (e.gap) check(gapsOf(m).some((g) => g.id === e.gap), `${id}: NEXT names a gap that is there (${e.gap})`);
  // The marks: both ends of what is open, and a pier moves one of them.
  const ends = (g) => gapEnds(s, map).filter((q) => q.y === g.y && q.x >= g.x0 && q.x <= g.x1).map((q) => `${q.x}:${q.dir}`).join(' ');
  const east = gapsOf(map).find((g) => g.id === 'home_e');
  check(ends(east) === '29:1 35:-1', `an open gap is marked at both ends (${ends(east)})`);
  s.vars.clauses.ch07_field.home_e = [{ id: 'not_for_resale', x: 29, n: 4, dir: 1 }];
  check(ends(east) === '33:1 35:-1', `and from the end of a pier (${ends(east)})`);
  check(ends(gapsOf(map).find((g) => g.id === 'north')) === '', 'a bridge is not marked');
});

group('terms: every gap can be crossed with the smallest bank', (check) => {
  const manifest = JSON.parse(readFileSync(path.join(DATA, '..', '..', 'assets', 'generated', 'manifest.json'), 'utf8'));
  let n = 0;
  for (const file of readdirSync(path.join(DATA, 'maps'))) {
    const map = readJson(path.join('maps', file));
    if (!gapsOf(map).length) continue;
    const { width } = mapSize(map);
    const solid = (x, y) => ['ground', 'deco'].some((l) => { const ch = map.layers[l] && map.layers[l][y] ? map.layers[l][y][x] : ' '; const t = ch && ch !== ' ' ? manifest[map.tileset].tiles[map.legend[ch]] : null; return !!(t && t.solid); });
    for (const g of gapsOf(map)) {
      n += 1;
      let open = 0;
      for (let x = g.x0; x <= g.x1; x++) if (solid(x, g.y)) open += 1;
      check(open === g.x1 - g.x0 + 1, `${map.id}/${g.id}: every tile of it is void`);
      const ends = [[g.x0 - 1, 'right'], [g.x1 + 1, 'left']].filter(([x]) => x >= 0 && x < width && !solid(x, g.y));
      check(ends.length > 0, `${map.id}/${g.id}: there is somewhere to stand`);
      for (const [x0, facing] of ends) {
        const s = state({ }, { ch07_termsOn: true });
        learnClause(s.vars, terms, 'void_where');
        const c = clauseOf(terms, 'void_where');
        const L = s.party.get('lucky');
        let x = x0; let shouts = 0;
        for (; shouts < 12; shouts++) {
          const spot = shoutAt(s, map, x, g.y, facing);
          if (!spot) break;
          if (breathNow(L, terms.riffs) < c.breath) setBreath(L, terms.riffs, c.breath); // standing still
          setBreath(L, terms.riffs, breathNow(L, terms.riffs) - c.breath);
          const b = layClause(s, map, spot, c);
          x = facing === 'right' ? b.x + b.n - 1 : b.x;
        }
        let across = true;
        for (let k = g.x0; k <= g.x1; k++) across = across && isCovered(s, map, k, g.y);
        check(across && shouts <= 6, `${map.id}/${g.id}: ${facing} from ${x0} in ${shouts} shouts`);
      }
    }
  }
  check(n > 0, 'and there are some');
});

// The manual's secrets (docs/MANUAL_SECRETS_DESIGN.md): the rules behind the dial, the knock, the save run, the clock
// and the JUKEBOX. The windows and the scripts are played in tests/secrets.mjs and its twin.
group("the manual's secrets", (check) => {
  // The dial: a wheel starts on its first character, and the spaces at either end are not part of the answer.
  const at = (set, text) => [...text].map((ch) => DIAL_SETS[set].indexOf(ch));
  check(dialValue('alnum', at('alnum', '13-B')) === '13-B' && dialValue('alnum', [0, 0, 0, 0]) === '0000', 'four wheels spell the form number');
  check(dialValue('letters', at('letters', 'DALE NIXON')) === 'DALE NIXON' && dialValue('letters', at('letters', 'NO        ')) === 'NO' && dialValue('letters', Array(10).fill(0)) === '', 'ten letter wheels spell a name, and blanks at the ends drop');
  check(dialValue('digits', at('digits', ITEM_NO)) === ITEM_NO && ITEM_NO.length === 13 && /^\d+$/.test(ITEM_NO), 'thirteen digit wheels spell the barcode');
  check(!DIAL_SETS.alnum.includes(' ') && DIAL_SETS.letters[0] === ' ' && DIAL_SETS.digits[0] === '0', 'a letter wheel starts blank; the others start on 0');

  // The knock: a bar of thirteen steps, a knock on 1, 4, 7, 10 and 12.
  const want = [1, 4, 7, 10, 12];
  const o = { steps: 13, stepMs: KNOCK_STEP_MS, window: KNOCK_WINDOW.normal };
  const tOf = (bar, step, off = 0) => (bar * 13 + (step - 1)) * KNOCK_STEP_MS + off;
  check(want.every((st) => knockAt(tOf(2, st), o).step === st && knockAt(tOf(2, st), o).bar === 2), 'a knock on a step is that step, in its bar');
  check(knockAt(tOf(1, 1, -80), o).step === 1 && knockAt(tOf(1, 1, -80), o).bar === 1, 'a knock a little early for the first step belongs to that bar');
  check(knockAt(tOf(0, 4, 0.45 * KNOCK_STEP_MS), o).step === 0 && knockAt(tOf(0, 4, 0.45 * KNOCK_STEP_MS), { ...o, window: KNOCK_WINDOW.wide }).step > 0, 'between steps it is nothing, and TIMING WIDE is kinder');
  check(knockMatches(want, want) && knockMatches([12, 10, 7, 4, 1], want), 'the five steps match, in any order they were sorted');
  check(!knockMatches([1, 4, 7, 10], want) && !knockMatches([1, 4, 7, 10, 12, 13], want) && !knockMatches([1, 4, 7, 10, 10], want) && !knockMatches([1, 4, 7, 10, 0], want), 'one short, one over, one twice or one off the step is 7/8 again');
  check(!knockMatches([1, 4, 7, 10], [1, 4, 7, 10, 12]) && !knockMatches([1, 3, 5, 7], want) && !knockMatches([], want), 'four on the floor is not thirteen');

  // The save run: thirteen in a row, one page, one save point, no step.
  const st = state();
  const here = { slot: 0, map: 'apartment', at: '4,5' };
  let n = 0;
  for (let i = 0; i < SECTION_13_SAVES; i++) n = countSave(st, here);
  check(n === 13 && st.vars.saveRun.n === 13, 'thirteen saves in a row count to thirteen');
  const back = new GameState(gameData, null).fromJSON(JSON.parse(JSON.stringify(st.toJSON())));
  check(back.vars.saveRun && back.vars.saveRun.n === 13, 'the run is in the save');
  const s2 = state();
  for (let i = 0; i < 12; i++) countSave(s2, here);
  breakSaveRun(s2);
  check(s2.vars.saveRun === null && countSave(s2, here) === 1, 'a step ends the run: twelve, a step and one more is one');
  for (let i = 0; i < 5; i++) countSave(s2, here);
  check(countSave(s2, { ...here, slot: 1 }) === 1 && countSave(s2, { ...here, slot: 1, map: 'rail_car' }) === 1 && countSave(s2, { slot: 1, map: 'rail_car', at: '9,9' }) === 1, 'another page, another map or another tile starts over');

  // The clock.
  check(parseClock('20:51').h === 20 && parseClock('8:51').h === 8 && parseClock('24:00') === null && parseClock('20:61') === null && parseClock('noon') === null, 'a clock reads HH:MM and nothing else');
  check(isEightFiftyOne(parseClock('20:51')) && !isEightFiftyOne(parseClock('20:50')) && !isEightFiftyOne(parseClock('20:52')) && !isEightFiftyOne(parseClock('8:51')) && !isEightFiftyOne(null), '8:51 is one minute, in the evening');
  const store = new Map();
  const fake = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const rowsAt = (clock) => optionRows(new Settings(fake, { clock: () => parseClock(clock) }));
  const blank = (rows) => rows.filter((r) => !r.label.trim());
  const noon = rowsAt('12:00');
  check(blank(noon).length === 1 && !noon.some((r) => /8:51/.test(r.label)), 'at noon one Options row has nothing on it');
  const eve = rowsAt('20:51');
  check(blank(eve).length === 0 && eve.length === noon.length && eve[noon.findIndex((r) => !r.label.trim())].label === 'IT IS 8:51.' && eve.find((r) => r.label === 'IT IS 8:51.').hint === 'Again.', 'at 20:51 that row reads IT IS 8:51., and the hint is Again.');
  check(blank(rowsAt('20:50')).length === 1 && blank(rowsAt('20:52')).length === 1 && blank(rowsAt('08:51')).length === 1, 'a minute either side, and the morning, leave it blank');
  check(new Settings(fake).clock().h === 12 && new Settings(fake).clock().m === 0, 'with no window the machine reads noon');

  // Heard songs and the JUKEBOX.
  const set = new Settings(fake);
  check(set.heard.length === 0 && set.jukebox === false, 'a new machine has heard nothing and has no JUKEBOX');
  for (const id of ['title', 'battle', 'title', 'band_monsters', 'band_monsters_138', 'no_such_song', 'eight_fifty_one']) set.noteHeard(id);
  check(new Settings(fake).heard.join() === 'title,battle,band_monsters,band_monsters_138,no_such_song,eight_fifty_one', 'each song is noted once, in the order heard, and kept on this machine');
  const rows = jukeboxRows(set.heard, SONGS);
  check(rows.map((r) => r.id).join() === 'title,battle,band_monsters,band_monsters_138,eight_fifty_one', 'the list is one row to a title, and an id that is not a song is not a row');
  check(jukeboxRows(['a', 'b'], { a: { id: 'a', title: 'Same' }, b: { id: 'b', title: 'Same' } }).length === 1, 'two songs under one title are one row, the first one heard');
  check(rows.find((r) => r.id === 'band_monsters').credit === BASS_BAND && rows.filter((r) => !/^band_/.test(r.id)).every((r) => r.credit === BASS_OTHER) && rows.find((r) => r.id === 'eight_fifty_one').title === '8:51', 'the band plays its own bass; everything else is Dale Nixon');
  set.unlockJukebox();
  check(new Settings(fake).jukebox === true && new Settings(fake).heard.length === 6, 'the JUKEBOX stays on this machine');
  check(Object.values(SONGS).every((sg) => typeof sg.title === 'string' && sg.title.length > 0 && sg.title.length <= 36), 'every song has a title that fits a JUKEBOX row');

  // The four-track (docs/ARCHITECTURE.md section 7).
  {
    const tape = blankTape(1, true);
    const gtr = tape.voices.guitar.parts[0];
    placeNote(gtr, 0, 1);
    check(stretchNote(gtr, 0, 1, 16) && stretchNote(gtr, 0, 1, 16) && gtr.slice(0, 4).join() === '1,-1,-1,0', 'a note stretches a step at a time');
    placeNote(gtr, 1, 3);
    check(gtr.slice(0, 4).join() === '1,3,0,0', 'a new note cuts the old one off, and does not take its tail');
    placeNote(gtr, 25, 2);
    check(!stretchNote(gtr, 25, 1, 26) && !stretchNote(gtr, 1, -1, 16), 'a note stops at the end of the bar, and is never shorter than a step');
    const m = meeting(tape, true);
    check(m.bars === 13 && m.voice === 'guitar' && m.ticks === 8 * 13 * 6, 'four over thirteen eighths: the ones meet every thirteen bars of four, eight of his');
    check(meeting(tape, false) === null, 'with everybody in four there is nothing to wait for');
    const bad = [];
    for (const drummer of [true, false]) for (const mt of METERS) for (let sc = 0; sc < SCALES.length; sc++) {
      const tp = blankTape(1, drummer);
      Object.assign(tp, { scale: sc, key: sc });
      for (const v of ['guitar', 'lead', 'bass']) { tp.voices[v].meter = mt.id; for (let r = 1; r <= 12; r++) tp.voices[v].parts[0][r - 1] = r; }
      tp.voices.lead.chain = [1, -1, 0, -1, -1, -1, -1, -1];
      const song = tapeSong(tp, 1, drummer);
      const errs = validateSong(song);
      const c = errs.length ? null : compileSong(song);
      const cyc = (n) => c.channels.find((q) => q.name === n).cycle;
      if (!(c && Math.abs(c.stepDur - 60 / tp.bpm / 12) < 1e-12 && cyc('guitar') === mt.steps * mt.every && cyc('lead') === 3 * cyc('guitar') && cyc('drums_k') === (drummer ? 78 : 48))) bad.push(`${mt.id} ${SCALES[sc].id} ${errs.join('; ')}`);
    }
    check(!bad.length, `a tape in any time signature and scale is a song, each voice in its own time: ${bad.join(' / ')}`);
    check(METERS.every((q) => q.groups.reduce((x, y) => x + y) === q.steps && q.steps <= 26), 'every time signature adds up');
    const thirteen = compileSong(tapeSong(tape, 1, true));
    check(thirteen.beatsPerBar === 13 && thirteen.accents.join() === '1,4,7,10,12', 'with Sticky on the drums the song counts in thirteen');
    check(normalizeTape({ voices: { guitar: { meter: '9/9', parts: [[99, 'x', 4]], chain: [7] } }, bpm: 9999, key: -1 }).voices.guitar.parts[0][2] === 4 && normalizeTape('junk') === null, 'a damaged tape still plays, and junk is a blank tape');
    const store = { v: null, getItem() { return this.v; }, setItem(_, x) { this.v = x; } };
    writeTapes(store, [null, tape]);
    check(readTapes(store)[0] === null && JSON.stringify(readTapes(store)[1]) === JSON.stringify(tape) && readTapes(null).length === 6, 'a tape comes back as it was written');
    check(!stickyOnKit({ peekSave: () => null }) && stickyOnKit({ peekSave: (n) => (n === 4 ? { party: ['lucky', 'sticky'] } : null) }), 'Sticky is on the drums once any page has him');
  }

  // SECTION 13 on the clipboard.
  const data = { tabs: readJson('tabs.json') };
  const none = tabsPage(state(), data.tabs);
  check(none.section13 && none.section13.held === false, 'without the page there is no sheet');
  const got = state();
  got.inventory.add('section_13', 1);
  const pg = tabsPage(got, data.tabs);
  check(pg.any && pg.section13.held && pg.section13.head === 'RETURNS' && pg.section13.head[pg.section13.pink] === 'N', 'with it, the sheet is RETURNS and the N is the pink letter');
  check(pg.section13.paragraphs.filter(Boolean).length === 5 && pg.section13.paragraphs.includes('Bring all eight mikes. A claim without all eight is not heard.') && pg.section13.paragraphs.every((p) => p.split(' ').every((w) => w.length <= 30)), 'five lines of the handbook\'s print, and every word fits across the sheet');
});

group('Chapter 8: the slow beat', (check) => {
  let now = 0;
  const clock = new BeatClock({ bpm: SLOW_BPM, beatsPerBar: 4, now: () => now });
  check(clock.read().barMs === SLOW_MS, 'one chord every four seconds');
  /** Press at `down`, let go at `up`, a frame at a time. */
  const hold = (down, up, mode = 'normal') => {
    const h = new SlowHold({ mode, clock });
    now = down; h.press();
    for (; now < up; now += 16) { const r = h.tick(); if (r) return r; }
    now = up;
    return h.release();
  };
  check(hold(2500, 4000) === 'on' && hold(2500, 4000 - 179) === 'on' && hold(2500, 4000 + 179) === 'on', 'inside 180 ms either way it lands');
  check(hold(2500, 4000 - 200) === 'early' && hold(2500, 4000 + 200) === 'late', 'outside it, it is early or late');
  check(hold(2500, 4000 - 300, 'wide') === 'on' && hold(2500, 4000 - 340, 'wide') === 'early' && hold(2500, 4000 + 300, 'wide') === 'on', 'TIMING WIDE is 320');
  check(hold(2500, 9000) === 'late', 'holding through it is late');
  check(hold(2500, 2600) === 'early', 'a tap is early');
  check(hold(3900, 4000) === 'early' && hold(3900, 8000) === 'on', 'a press on top of a chord is for the next one');
  check(hold(100, 9000, 'auto') === 'on', 'AUTO lets go by itself');
  { const h = new SlowHold({ mode: 'auto', clock }); now = 1000; h.press(); now = 1100; check(h.release() === null && h.tick() === null, 'and a tap on AUTO is a whole hold'); now = 4010; check(h.tick() === 'on', 'answered on the chord'); }
  check(armAt(0) === 0 && armAt(2000) === 0 && armAt(3000) > 0.3 && armAt(3000) < 0.8 && armAt(3650) === 1 && armAt(3999) < 0.02, 'the arm goes up, and comes down on the chord');
  check(armPose(0) === 0 && armPose(2700) === 1 && armPose(3600) === 2, 'in three poses');
  check(chordOffset(3900) === -100 && chordOffset(120) === 120, 'how far the nearest one is');
});

group('Chapter 8: landmarks', (check) => {
  const map = { id: 'm', landmarks: [{ id: 'a', x: 4, y: 4, w: 4, h: 4 }, { id: 'b', x: 10, y: 4, w: 4, h: 4 }] };
  const st = state();
  check(facedLandmark(st, map, 5, 8, 'up').id === 'a' && facedLandmark(st, map, 5, 8, 'down') === null && facedLandmark(st, map, 9, 5, 'right').id === 'b' && facedLandmark(st, map, 9, 5, 'left') === null, 'faced from the edge, and only that one');
  check(facedLandmark(st, map, 8, 5, 'left').id === 'a' && facedLandmark(st, map, 5, 8, 'up', () => false) === null, 'from any side, and not before its time');
  const before = st.vars.ch08_set;
  setLandmark(st, 'a', 'down'); setLandmark(st, 'b', 'gone');
  check(st.vars.ch08_set !== before && landmarkState(st, 'a') === 'down' && landmarkState(st, 'b') === 'gone' && landmarkState(st, 'c') === null, 'kept in the save by name');
  check(isRoof(st, map, 4, 4) && isRoof(st, map, 7, 7) && !isRoof(st, map, 8, 7) && !isRoof(st, map, 10, 4), 'one that is down is floor; one that was let go is not');
  check(facedLandmark(st, map, 5, 8, 'up') === null, 'and it is not asked again');
  const back = new GameState(gameData, null).fromJSON(JSON.parse(JSON.stringify(st.toJSON())));
  check(landmarkState(back, 'a') === 'down', 'it is there after a load');
});

group('Chapter 8: who walks in front', (check) => {
  const st = state();
  const first = st.party.members[0].id;
  check(leaderOf(st).id === first, 'the first member, as ever');
  st.vars.leader = 'nobody';
  check(leaderOf(st).id === first, 'somebody who is not here is not in front');
  const other = st.party.members[1];
  if (other) { st.vars.leader = other.id; check(leaderOf(st) === other && st.party.members[0].id === first, 'the story can put another one there, and the band is in its own order'); }
  check(leaderOf(null) === null, 'and nobody is nobody');
});

group('The band\'s order', (check) => {
  const st = state();
  st.vars.leader = null;
  for (const id of ['phoenix', 'diego']) st.party.add(id);
  const was = st.party.members.map((m) => m.id);
  const last = was[was.length - 1];
  st.party.get('lucky').level = 7;
  check(st.party.swap('lucky', last) && st.party.members[0].id === last && st.party.members[was.length - 1].id === 'lucky', 'two members trade places');
  check(!st.party.swap('lucky', 'lucky') && !st.party.swap('lucky', 'nobody') && st.party.size === was.length, 'nobody trades with themselves, or with somebody who is not here');
  check(leaderOf(st).id === 'lucky', 'Lucky still walks in front');
  const back = new GameState(gameData, null).fromJSON(JSON.parse(JSON.stringify(st.toJSON())));
  check(back.party.members.map((m) => m.id).join() === st.party.members.map((m) => m.id).join(), 'the order is in the save');
  const box = new Map();
  const kept = new GameState(gameData, { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) }).fromJSON(st.toJSON());
  kept.save(1);
  check(kept.peekSave(1).level === 7, 'the save page still shows Lucky\'s level');
});

group('Chapter 9: the count', (check) => {
  const beat = 480; const four = beat * 3; const w = TIMING_WINDOWS.normal;
  check(judgeCount(-1, beat, 'normal') === null, 'nothing has been counted yet');
  check(judgeCount(four, beat, 'normal') === 'on' && judgeCount(four - w, beat, 'normal') === 'on' && judgeCount(four + w, beat, 'normal') === 'on', 'on the four, and either side of it');
  check(judgeCount(four - w - 1, beat, 'normal') === 'early' && judgeCount(0, beat, 'normal') === 'early' && judgeCount(four + w + 1, beat, 'normal') === 'late', 'early and late');
  check(judgeCount(four - beat - 1, beat, 'normal', true) === null && judgeCount(four - beat, beat, 'normal', true) === 'on' && judgeCount(four * 10, beat, 'normal', true) === 'on', 'the third count cannot be missed: anything after three');
});

group('Chapter 9: a branch, rearranged', (check) => {
  const practice = readJson('practice.json');
  const branch = branchesOf(practice, 'lucky').find((b) => b.id === 'guitar');
  const paid = branch.nodes.filter((n) => !n.story && n.tier <= 2).slice(0, 3);
  const given = branchesOf(practice, 'lucky').flatMap((b) => b.nodes).find((n) => n.story).id;
  const cost = paid.reduce((n, x) => n + practice.tiers.find((t) => t.tier === x.tier).cost, 0);
  const m = { id: 'lucky', chops: 2, nodes: [given, ...paid.map((n) => n.id)] };
  check(boughtIn(practice, m, 'guitar').chops === cost && cost > 0, 'what it cost', cost);
  check(refundBranch(practice, m, 'guitar') === cost && m.chops === 2 + cost, 'every jammy comes back');
  check(m.nodes.join() === given, 'what the story gave stays', m.nodes);
  check(refundBranch(practice, m, 'guitar') === 0 && m.chops === 2 + cost, 'and once is once');
});

group('Chapter 9: whose invoice it is', (check) => {
  const st = state();
  st.money = 5;
  st.addMoney(-5, 'BEAM EXTRACTION', 'bajonka');
  const line = ledgerPage(st).lines.find((l) => l.t === 'BEAM EXTRACTION');
  check(st.money === 0 && line && line.a === -5 && line.by === 'bajonka', 'it is on the ledger with her mark', line);
});

group('a tap turns, a hold walks', (check) => {
  const pad = (held = null, just = [], stride = null) => ({ stride, heldDirection: () => held, justPressed: (d) => just.includes(d) });
  const is = (m, dir, walk) => !!m && m.dir === dir && m.walk === walk;
  let s = new Steering();
  check(is(s.next(pad('up', ['up']), 0, 'left'), 'up', false), 'a new side turns first');
  check(s.next(pad('up'), TURN_MS - 1, 'up') === null, 'and waits');
  check(s.next(pad(), TURN_MS, 'up') === null && is(s.next(pad('left', ['left']), 9999, 'up'), 'left', false), 'let go: only a turn, and the next one starts over');
  s = new Steering(); s.next(pad('up', ['up']), 0, 'left');
  check(is(s.next(pad('up'), TURN_MS, 'up'), 'up', true), 'held: it walks');
  s.during(pad('up'));
  check(is(s.next(pad('right'), 500, 'up'), 'right', true), 'a corner taken while walking never waits');
  check(is(new Steering().next(pad('up', ['up']), 0, 'up'), 'up', true), 'the way they face walks at once');
  check(is(new Steering().next(pad(null, ['down']), 0, 'up'), 'down', false), 'a tap shorter than a frame still turns');
  s = new Steering(); s.during(pad('up', ['left']));
  check(is(s.next(pad(), 0, 'up'), 'left', false), 'a tap mid-step turns when the step ends');
  s.during(pad('up', ['left']));
  check(is(s.next(pad('up'), 0, 'up'), 'left', true), 'unless a direction is held: then it is a corner');
  s.during(pad('up', ['left'])); s.reset();
  check(s.next(pad(), 0, 'up') === null, 'a script that takes the player forgets it');
  check(is(new Steering().next(pad('up', ['up'], 'up'), 0, 'left'), 'up', true), 'Debug.press skips the turn');
});

process.stdout.write(`${JSON.stringify({ test: 'field.test', ok: failures === 0, checks: total, failures })}\n`);
process.exit(failures === 0 ? 0 : 1);
