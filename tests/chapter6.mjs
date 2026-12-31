#!/usr/bin/env node
// Chapter 6, "Planets Collide": the honest playthrough (docs/chapters/CH06_DESIGN.md "Tests").
// From tests/fixtures/ch06_start.json (a real end-of-Chapter-5 save) through CONTINUE on the title screen: the floor
// that leans, THE DEPOSIT, the stairs, the Claims Adjuster, the roof, the Sludge Duel, the ten seconds, the asteroid,
// RESOLVE, and the title. Every step is a key press and every map is walked. When something is in the way the test does
// what the game says to do: it waits for the low note.
//
//   node tests/chapter6.mjs                     (builds first; EXPLORE_KEEP_DIST=1 reuses dist/)
//   CH6_END_FIXTURE_OUT=path                    also writes the end-of-chapter save (tests/fixtures/ch07_start.json)
//   CH6_FROM=roof|asteroid                      starts later, on the same save moved on by flags
//   CH6_DUMP=path                               also writes every line, card and battle decision
//
// Prints one JSON line and exits non-zero on any failure, console error included.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, openGame, makeDriver, ch2Plan, gridEarFn, idleOnMap, has, qty, party, member, say, sleep, GameOverSignal } from './lib/harness.mjs';

/** What the comic says, in the order it says it (docs/comic-outlines/). */
const CANON = [
  ['diego', 'Did I do that?'],
  ['laserstein', 'God wants the real estate cleared.'],
  ['lucky', 'God does not want an apartment in Minneapolis!'],
  ['diego', 'Man. Listen to that LOW END.'],
  ['narrator', 'The next snare hit is in fifteen minutes. Sticky is trying to wait.'],
  ['lucky', 'Bajonka... where is the case? Where is my guitar?'],
  ['phoenix', 'My brain thinks the landlord is going to claim this was our fault. We are never getting that deposit back.'],
  ['lucky', "Get the synth in the pod. We're finding Laserstein. And we're getting a new guitar."],
];

/** One big hit beats many small ones: what the Adjuster's tip says. Everything else is `ch2Plan`. */
export function ch6Plan(b) {
  const base = ch2Plan(b);
  const me = b.party.find((c) => c.uid === b.actor);
  const t = b.enemies.find((c) => c.id === 'claims_adjuster' && !c.ko);
  if (!me || !t || base.cmd === 'item' || (base.cmd === 'riff' && ['positive_vibration', 'shared_aura'].includes(base.entry))) return base;
  const big = { lucky: ['guitar_swing', 'power_chord'], phoenix: ['root_note'], diego: ['heavy'], sticky: ['thirteen_eight'] }[me.id] || [];
  const ok = big.find((id) => b.riffs.some((e) => e.id === id && !e.disabled));
  if (ok) return { cmd: 'riff', entry: ok, target: t.uid };
  return b.riffs.length && me.amp < 7 ? { cmd: 'tune' } : { cmd: 'strum', target: t.uid };
}

async function main() {
  const startedAt = Date.now();
  const checks = [];
  const failures = [];
  const notes = [];
  const levels = {};
  const report = { test: 'chapter6', ok: false, checks: 0, failures, levels, durationMs: 0, screenshots: [], notes, consoleErrors: [] };
  const game = await openGame({ name: 'chapter6' });
  const { log } = game;
  const check = (name, ok, detail) => {
    checks.push({ name, ok: !!ok });
    if (!ok) { failures.push(`${name}${detail !== undefined ? ` (${JSON.stringify(detail)})` : ''}`); log(`FAIL ${name} ${detail !== undefined ? JSON.stringify(detail) : ''}`); }
  };

  const defaultPick = (labels, m) => {
    const l0 = labels[0] || '';
    if (['[Kick it loose]', '[Set up]'].includes(l0)) return 0;
    if (/^(PAGE|DISC) \d /.test(l0) && m) return m.selected; // CONTINUE's page list: the cursor starts on the newest page
    if (l0 === 'New Game') return labels.indexOf('Continue');
    if (/^INITIAL HERE/.test(l0)) return labels.findIndex((l) => /^(PAGE 1|DISC 2)/.test(l));
    notes.push(`menu with no policy: ${JSON.stringify(labels)}; picked 0`);
    return 0;
  };
  const insertUp = (p, sprite) => !!(p.ui && p.ui.insert && p.ui.insert.sprite === sprite && p.ui.top && ['open', 'complete'].includes(p.ui.top.state));
  const on = (p, map) => p.snap.map === map && p.scene === 'Explore';
  const talking = (p, who, text) => say(p).who === who && say(p).state === 'complete' && (!text || String(say(p).text || '').replace(/\s+/g, ' ').includes(text));
  const fighting = (p, id, round = 1) => !!(p.battle && p.battle.id === id && p.battle.menu && p.battle.menu.kind === 'command' && p.battle.round >= round);
  const F = (p) => p.snap.flags;
  const WANTS = [
    { name: 'ch6_01_card', when: (p) => !!(p.ui && p.ui.top && p.ui.top.type === 'card' && p.ui.top.canSkip) },
    { name: 'ch6_02_did_i', when: (p) => on(p, 'ch06_apartment') && talking(p, 'diego', 'Did I do that') },
    { name: 'ch6_03_window', when: (p) => insertUp(p, 'obj_window_planet') },
    { name: 'ch6_04_closer', when: (p) => on(p, 'ch06_apartment') && talking(p, 'diego', 'closer than usual') },
    { name: 'ch6_05_tuning', when: (p) => on(p, 'ch06_apartment') && talking(p, 'diego', "He's tuning") },
    { name: 'ch6_06_apartment', when: (p) => on(p, 'ch06_apartment') && idleOnMap(p) && F(p).ch06_leanTaught === true },
    { name: 'ch6_07_checklist', when: (p) => insertUp(p, 'obj_checklist') },
    { name: 'ch6_08_patched', when: (p) => on(p, 'ch06_apartment') && talking(p, 'narrator', 'It fits') },
    { name: 'ch6_09_hall', when: (p) => on(p, 'ch06_hall') && idleOnMap(p) },
    { name: 'ch6_10_closet', when: (p) => on(p, 'ch06_closet') && idleOnMap(p) },
    { name: 'ch6_11_shell', when: (p) => insertUp(p, 'obj_fur_shell') },
    { name: 'ch6_12_scraped', when: (p) => on(p, 'ch06_closet') && idleOnMap(p) && F(p).ch06_scraped === true },
    { name: 'ch6_13_receipt', when: (p) => insertUp(p, 'obj_deposit_receipt') },
    { name: 'ch6_14_stairs', when: (p) => on(p, 'ch06_stairs') && idleOnMap(p) },
    { name: 'ch6_15_landing', when: (p) => fighting(p, 'ch06_landing') },
    { name: 'ch6_16_spin', when: (p) => fighting(p, 'ch06_spin_cycle') },
    { name: 'ch6_17_notice', when: (p) => insertUp(p, 'obj_frame_sign') },
    { name: 'ch6_18_adjuster', when: (p) => on(p, 'ch06_stairs') && talking(p, 'adjuster', 'about the loss') },
    { name: 'ch6_19_claim', when: (p) => insertUp(p, 'obj_claim_form') },
    { name: 'ch6_20_adjuster_fight', when: (p) => fighting(p, 'ch06_adjuster') },
    { name: 'ch6_21_roof', when: (p) => on(p, 'ch06_roof') && talking(p, 'narrator', 'snow is falling up') },
    { name: 'ch6_22_golem', when: (p) => on(p, 'ch06_roof') && talking(p, 'diego', 'for tonnage') },
    { name: 'ch6_23_laserstein', when: (p) => on(p, 'ch06_roof') && talking(p, 'laserstein', 'Good evening') },
    { name: 'ch6_24_again', when: (p) => on(p, 'ch06_roof') && talking(p, 'laserstein', 'From the top') },
    { name: 'ch6_25_roof_free', when: (p) => on(p, 'ch06_roof') && idleOnMap(p) && F(p).ch06_broadcast === true },
    { name: 'ch6_26_records', when: (p) => insertUp(p, 'obj_records_sign') },
    { name: 'ch6_27_rack', when: (p) => insertUp(p, 'obj_pod_rack') },
    { name: 'ch6_28_setup', when: (p) => on(p, 'ch06_roof') && talking(p, 'lucky', 'We push back') },
    { name: 'ch6_29_duel_1', when: (p) => fighting(p, 'ch06_sludge_duel', 1) },
    { name: 'ch6_30_duel_3', when: (p) => fighting(p, 'ch06_sludge_duel', 3) },
    { name: 'ch6_31_duel_5', when: (p) => fighting(p, 'ch06_sludge_duel', 5) },
    { name: 'ch6_32_duel_6', when: (p) => fighting(p, 'ch06_sludge_duel', 6) },
    { name: 'ch6_33_one_more', when: (p) => !!(p.battle && p.battle.menu && p.battle.menu.items && p.battle.menu.items[0].id === 'finale') },
    { name: 'ch6_40_asteroid', when: (p) => on(p, 'ch06_asteroid') && idleOnMap(p) },
    { name: 'ch6_41_ask', when: (p) => on(p, 'ch06_asteroid') && talking(p, 'lucky', 'where is the case') },
    { name: 'ch6_42_cymbal', when: (p) => insertUp(p, 'obj_cymbal_belt') },
    { name: 'ch6_43_shannon', when: (p) => insertUp(p, 'obj_shannon_pod') },
    { name: 'ch6_44_deposit', when: (p) => on(p, 'ch06_asteroid') && talking(p, 'phoenix', 'claim this was') },
    { name: 'ch6_45_puddle', when: (p) => on(p, 'ch06_asteroid') && talking(p, 'narrator', 'does not get to the clank') },
    { name: 'ch6_46_equip', when: (p) => !!(p.ui && p.ui.top && p.ui.top.type === 'insert' && p.ui.top.state === 'open' && F(p).ch06_puddled) },
    { name: 'ch6_47_resolve', when: (p) => on(p, 'ch06_asteroid') && talking(p, 'lucky', 'a new guitar') },
    { name: 'ch6_48_end_equip', when: (p) => !!(p.ui && p.ui.top && p.ui.top.type === 'insert' && p.ui.top.state === 'open' && d.cards.some((c) => c.text === 'END OF DISC 1.')) },
  ];
  const d = makeDriver(game, { defaultPick, makePlan: ch6Plan, wants: WANTS, notes });
  const { ev, probe, drive, driveIdle, goTo, interact, pos, seen, seenLine, seenIndex, cards, press } = d;
  const toasts = () => ev(() => window.__toasts || []);
  const songs = () => ev(() => window.__songs || []);
  const captioned = (text) => cards.some((c) => c.type === 'caption' && c.text === text);
  const lean = () => ev(() => { const ex = window.__slime.explore(); return ex && ex.lean ? ex.lean.debug() : null; });
  const inter = () => ev(() => {
    const s = window.__slime.game.scene.getScene('Intermission');
    return s && window.__slime.game.scene.isActive('Intermission') ? { part: s.part, elapsed: Math.round(s.elapsed), row: s.rowText, waiting: !!s.waiting } : null;
  });
  const held = () => ev(() => JSON.parse(window.__slime.state.checkpoint));
  const save1 = () => ev(() => JSON.parse(localStorage.getItem('smfos.save.1')));
  /** Stand where you are until the floor goes the other way, and until whatever that started is over. */
  const waitForNote = async (label) => {
    const l = await lean();
    if (!l) throw new Error(`${label}: the floor is not leaning`);
    for (let i = 0; i < 400; i++) { const now = await lean(); if (now && now.flips !== l.flips && !now.busy) return driveIdle(`${label}: after the note`); await sleep(100); }
    throw new Error(`${label}: the low note never came`);
  };
  /** Walk to a tile. When there is no way through, do what the tip says. */
  const climb = async (x, y, label, opts = {}) => {
    let p = null;
    for (let tries = 0; tries < 5; tries++) {
      const n = notes.length;
      p = await goTo(x, y, label, opts);
      const stuck = notes.slice(n).some((t) => /no route/.test(t));
      if (!stuck) return p;
      notes.length = n;
      report.waits = (report.waits || 0) + 1;
      p = await waitForNote(label);
    }
    throw new Error(`${label}: no way through after five notes, at ${JSON.stringify(pos(p))}`);
  };

  const fixture = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch06_start.json'), 'utf8'));
  const FROM = process.env.CH6_FROM || '';
  if (FROM) {
    Object.assign(fixture, { chapter: 6, map: 'ch06_stairs', x: 11, y: 3, facing: 'up' });
    Object.assign(fixture.flags, { ch6Started: true, ch06_leanTaught: true, ch06_ampsUp: true, ch06_noticeSeen: true, ch06_leanFight: true, cleared_ch06_landing: true, cleared_ch06_spin_cycle: true, ch06_adjusted: true, ch06_depositHeld: true, ch06_depositDone: true, ch06_patched: true, ch06_scraped: true, ch06_receipt: true });
    fixture.vars.deadlineLabel = 'PLANET'; fixture.vars.deadlineValue = 'NEAR';
    if (FROM === 'asteroid') { Object.assign(fixture, { map: 'ch06_asteroid', x: 12, y: 8, }); Object.assign(fixture.flags, { ch06_collided: true, disc2: true }); Object.assign(fixture.vars, { resumeAt: 'ch06_card', ch06_vanMoney: 4 }); delete fixture.vars.deadlineLabel; delete fixture.vars.deadlineValue; }
  }
  try {
    // ==== boot: the end-of-Chapter-5 save is on page 1 ========================================================
    await d.boot();
    await ev((save) => { localStorage.setItem('smfos.save.1', JSON.stringify(save)); }, fixture);
    let p = await d.boot();
    await ev(() => {
      const ui = window.__slime.services.ui, audio = window.__slime.services.audio;
      window.__toasts = [];
      const orig = ui.toast.bind(ui);
      ui.toast = (text, ...rest) => { window.__toasts.push(String(text)); return orig(text, ...rest); };
      window.__songs = [];
      const play = audio.playMusic.bind(audio);
      audio.playMusic = (id, ...rest) => { window.__songs.push(id); return play(id, ...rest); };
    });
    // A player who has read the tips: the swings land.
    await ev(() => { window.__slime.beat = 'on'; });
    await ev(gridEarFn, [1, 1, 1, 1, 1]);
    check('0 title up with the Chapter 5 save on page 1', p.scene === 'Title' && (await ev(() => window.__slime.state.hasSave(1))) === true, p.scene);

    let said = 0;
    if (!FROM) {
    // ==== CS6-01, CS6-02: the apartment =======================================================================
    p = await driveIdle('CONTINUE -> ch06_start');
    check('1 chapter 6, in the apartment, everybody fed', p.snap.chapter === 6 && p.snap.map === 'ch06_apartment' && F(p).ch6Started === true && p.snap.party.every((m) => m.hp > 0), { chapter: p.snap.chapter, map: p.snap.map });
    check('1 the card, tilted', cards.some((c) => c.type === 'card'), cards.slice(0, 3));
    check('1 what is that, and it is Wisconsin', [['diego', 'Did I do that?'], ['phoenix', "My brain thinks you clicked it on. My brain thinks that isn't what clicking it on does."], ['lucky', 'What is that?'], ['phoenix', "My brain thinks that's Wisconsin. My brain has seen the pan."], ['shannon', "That's not weather. That's somebody playing."], ['diego', "He's not playing yet, man. He's tuning."], ['lucky', 'Get the amps.']].every(([w, t], i, a) => seenIndex(w, t) >= 0 && (i === 0 || seenIndex(w, t) > seenIndex(...a[i - 1]))), seen.slice(0, 16).map((x) => x.text));
    check('1 the tag reads the planet', p.deadline === 'PLANET: FAR', p.deadline);
    const l = await lean();
    check('1 the floor leans, and it says so once', l && l.down === 'left' && seenLine('narrator', 'The low note changes which way is down.'), l);
    check('1 the tuning is on', p.music === 'ch06_tuning', p.music);
    levels.start = member(p.snap, 'lucky').level;

    // ==== the lean, on foot ===================================================================================
    const before = p.entities.filter((e) => ['table', 'cups', 'toaster'].includes(e.id)).map((e) => [e.id, e.x]);
    p = await waitForNote('the first note');
    const after = p.entities.filter((e) => ['table', 'cups', 'toaster'].includes(e.id)).map((e) => [e.id, e.x]);
    check('1 the loose things went', before.length === 3 && after.every(([, x], i) => x !== before[i][1]), { before, after });

    // ==== THE DEPOSIT =========================================================================================
    p = await interact(9, 5, 'the checklist');
    check('2 THE DEPOSIT is clipped in', F(p).ch06_depositHeld === true && has(p.snap, 'tab_deposit'), null);
    p = await interact(2, 8, 'Shannon');
    check('2 the receipt', F(p).ch06_receipt === true && has(p.snap, 'deposit_receipt') && seenLine('shannon', "I've been sitting on something since I moved in."), seen.slice(-4));
    p = await climb(9, 4, 'the kanban');
    p = await interact(9, 3, 'the kanban');
    check('2 kicked', F(p).ch06_kicked === true, null);
    for (let i = 0; i < 3 && !F(p).ch06_patched; i++) p = await waitForNote('the door');
    check('2 CLANK. It fits.', F(p).ch06_patched === true && seenLine('sticky', 'CLANK.') && seenLine('narrator', 'It fits. It is a refrigerator door. It fits.'), F(p).ch06_kicked);
    p = await climb(0, 11, 'the hall', { until: (q) => q.snap.map === 'ch06_hall' });
    p = await driveIdle('the hall');
    p = await climb(2, 3, 'the closet', { until: (q) => q.snap.map === 'ch06_closet' });
    p = await driveIdle('the Sanctuary');
    check('2 it does not lean in here', (await lean()) === null, null);
    p = await interact(8, 8, 'the guest book');
    check('2 LINER NOTES', has(p.snap, 'credit_ch06') && seenLine('narrator', 'BASS: DALE NIXON.'), seen.slice(-2));
    for (const [x, y] of [[6, 6], [7, 6], [8, 6], [5, 7], [9, 7]]) p = await interact(x, y, `fur ${x},${y}`);
    check('2 it comes off in one piece', F(p).ch06_scraped === true && d.inserts.includes('obj_fur_shell'), p.snap.vars.ch06_fur);
    p = await goTo(7, 9, 'out', { until: (q) => q.snap.map === 'ch06_hall' });
    p = await driveIdle('the hall again');
    p = await climb(15, 10, 'home', { until: (q) => q.snap.map === 'ch06_apartment' });
    p = await driveIdle('home');
    p = await climb(8, 7, 'to Phoenix');
    p = await interact(8, 6, 'Phoenix');
    check('2 three ticks', F(p).ch06_depositDone === true && seenLine('phoenix', "My brain thinks we're getting it back."), null);
    const saves0 = p.snap.vars.saveCount || 0;
    p = await interact(4, 6, 'Bajonka');
    check('2 hold on, and initial', p.snap.vars.saveCount === saves0 + 1, p.snap.vars.saveCount);

    // ==== the stairs ==========================================================================================
    p = await climb(12, 13, 'the front door', { until: (q) => q.snap.map === 'ch06_stairs' });
    p = await driveIdle('the stairs');
    p = await climb(13, 23, 'the first flight', { until: (q) => F(q).cleared_ch06_landing === true });
    p = await climb(13, 21, 'the landing', { until: (q) => F(q).cleared_ch06_landing === true });
    p = await driveIdle('the landing: won');
    check('3 the landing', F(p).cleared_ch06_landing === true && !p.entities.some((e) => ['dolly_a', 'sign_a', 'dolly_b'].includes(e.id)), pos(p));
    p = await climb(2, 9, 'the second flight', { until: (q) => F(q).cleared_ch06_spin_cycle === true });
    p = await driveIdle('the spin cycle: won');
    check('3 the spin cycle', F(p).cleared_ch06_spin_cycle === true, pos(p));
    p = await climb(7, 3, 'the top landing');
    check('3 leave your belongings', F(p).ch06_noticeSeen === true && seenLine('phoenix', 'My brain thinks we should wear anything we like.'), null);
    p = await interact(7, 2, 'Bajonka');

    // ==== CS6-03: the Claims Adjuster =========================================================================
    p = await climb(11, 3, 'the roof door', { until: (q) => F(q).ch06_adjusted === true });
    p = await driveIdle('the Adjuster: won');
    check('4 I am early', ['Good evening. I am here about the loss.', 'I am early.', 'It saves time.', 'I will put: ACT OF GOD.'].every((t) => seenLine('adjuster', t)), seen.slice(-10));
    check('4 the door is open, and it is near', F(p).ch06_adjusted === true && p.deadline === 'PLANET: NEAR', p.deadline);
    levels.adjuster = member(p.snap, 'lucky').level;

    }
    if (FROM !== 'asteroid') {
    // ==== CS6-04, CS6-05: the roof ============================================================================
    if (FROM) p = await driveIdle('CONTINUE -> the top landing');
    p = await interact(7, 2, 'Bajonka again');
    p = await climb(11, 1, 'up', { until: (q) => q.snap.map === 'ch06_roof' });
    p = await driveIdle('the golem and the broadcast');
    check('5 Kurt, and one letter', seenLine('diego', "That's Kurt Breezestein, man. They disqualified him for tonnage.") && seenLine('phoenix', 'My brain thinks that was one letter.'), seen.slice(-10));
    check('5 the real estate', seenLine('laserstein', 'God wants the real estate cleared. He was very specific about the parcels.') && seenLine('lucky', 'God does not want an apartment in Minneapolis!'), null);
    p = await interact(17, 10, 'the sign on the other roof');
    p = await interact(6, 16, 'the pod rack');
    p = await interact(11, 13, 'the water tank', { settle: false });
    await drive('the duel', (q) => q.scene === 'Battle' && !!q.battle, { predFirst: true });
    check('5 the roof is a checkpoint before the count is up, and writes no page', (await save1()).flags.ch06_onRoof !== true && (await held()).flags.ch06_onRoof === true, null);

    // ==== CS6-06: the Sludge Duel =============================================================================
    const bars = [];
    d.onBattleMenu = async (q) => { const k = await ev(() => { const m = window.__slime.services.battle.model; const e = m.enemies().find((c) => c.id === 'kurt'); return e ? [m.round, e.bar.value, m.party().find((c) => c.id === 'diego').status.map((x) => x.id)] : null; }); if (k) bars.push(k); };
    await drive('the last chord -> the dark', (q) => q.scene === 'Intermission' || q.scene === 'Explore' && q.snap.map === 'ch06_asteroid', { predFirst: true, timeout: 400_000 });
    d.onBattleMenu = null;
    const read = (n) => (bars.find((b) => b[0] === n) || [])[1];
    check('6 the bar reads what it reads', [1, 2, 3, 4, 5, 6].map(read).join() === '0,12,26,42,60,80', bars.map((b) => b.slice(0, 2)));
    check('6 Diego listens, and comes back', bars.some((b) => b[0] < 4 && b[2].includes('REVERENT')) && bars.filter((b) => b[0] >= 4 && b[0] < 7).every((b) => !b[2].includes('REVERENT') || b[0] === 4), bars);

    // ==== the ten seconds =====================================================================================
    let i6 = null;
    for (let i = 0; i < 200 && !(i6 && i6.part === 'card' && i6.waiting); i++) { i6 = await inter(); await sleep(20); }
    check('7 PLEASE TURN THE CARTRIDGE OVER, and it waits', i6 && i6.part === 'card', i6);
    const mid = await held();
    check('7 the checkpoint in the dark: disc 2, and the money is in the van', mid.flags.disc2 === true && mid.map === 'ch06_asteroid' && mid.vars.resumeAt === 'ch06_card' && mid.vars.ch06_vanMoney === mid.money && mid.money > 0, { map: mid.map, money: mid.money, r: mid.vars.resumeAt });
    check('7 everybody has what they had on', mid.party.find((m) => m.id === 'lucky').equip.instrument === null && !mid.inventory.some((e) => ['price_tag_jacket', 'hoodie', 'poncho', 'folding_table', 'fried_pedalboard'].includes(e.id)) && has(mid, 'tinny_ride_cymbal') && mid.party.find((m) => m.id === 'phoenix').equip.instrument === 'synth', { p: mid.party.map((m) => [m.id, m.equip]), inv: mid.inventory.map((e) => e.id) });
    await d.shot('ch6_34_card', { freeze: false });
    await press('confirm');
    let row = '';
    for (let i = 0; i < 300 && !/^DISC 2/.test(row); i++) { const x = await inter(); if (x && x.row) row = x.row; if (/^DISC 2/.test(row)) break; await sleep(10); }
    check('7 the row is typed over', /^DISC 2/.test(row), row);
    await d.shot('ch6_35_row', { freeze: false });

    }
    // ==== CS6-07 to CS6-10: the asteroid ======================================================================
    said = seen.length;
    // From the save made in the dark: the card, and the row, and here.
    if (FROM === 'asteroid') { await drive('CONTINUE -> the card', (q) => q.scene === 'Intermission', { predFirst: true }); await sleep(400); await press('confirm'); }
    await drive('the drift', (q) => q.scene === 'Explore' && q.snap.map === 'ch06_drift' && !q.transitioning, { predFirst: true });
    await sleep(1500);
    await d.shot('ch6_36_drift', { freeze: true });
    p = await driveIdle('the debris');
    check('8 on the asteroid, and nobody has said anything', p.snap.map === 'ch06_asteroid' && seen.length === said && p.snap.vars.resumeAt == null, seen.slice(said));
    p = await interact(8, 7, 'her, too early');
    check('8 there are still places to look', seenLine('narrator', 'She is chewing. There are still places to look.') && !F(p).ch06_guitarLost, null);
    p = await interact(6, 7, 'the couch');
    p = await interact(10, 5, 'the synth');
    p = await interact(14, 7, 'the pod');
    check('8 three places', p.snap.vars.ch06_looked === 3, p.snap.vars.ch06_looked);
    p = await interact(8, 7, 'her', { settle: false });
    p = await drive('the case -> the deposit -> RESOLVE -> the title', (q) => q.scene === 'Title', { timeout: 200_000 });
    const canon = FROM ? CANON.slice(FROM === 'asteroid' ? 5 : 1) : CANON;
    check('9 the comic, in order', canon.every(([w, t], i) => seenIndex(w, t) >= 0 && (i === 0 || seenIndex(w, t) > seenIndex(...canon[i - 1]))), canon.map(([w, t]) => [t.slice(0, 24), seenIndex(w, t)]));
    check('9 she saved the cymbal, and Little Guy', d.inserts.includes('obj_cymbal_belt') && seenLine('narrator', 'She saved the cymbal.') && d.inserts.includes('obj_cup_holder_guy'), null);
    check('9 it was a tidy closet', seenLine('phoenix', 'My brain thinks I scraped the closet.'), null);
    check('9 the money was in the van', seen.some((x) => /^The \d+ dollars were in the van\.$/.test(x.text)), seen.slice(-12));
    check('9 END OF DISC 1.', captioned('END OF DISC 1.'), cards.slice(-4));
    const end = await save1();
    levels.end = member(end, 'lucky').level;
    check('END broke, on disc 2, with RESOLVE', end.flags.ch6Complete === true && end.flags.disc2 === true && end.money === 0 && end.party.find((m) => m.id === 'lucky').nodes.includes('resolve') && end.vars.deadlineLabel === undefined, { money: end.money, nodes: end.party[0].nodes, tag: end.vars.deadlineLabel });
    check('END the band is the band', party(end) === 'lucky,phoenix,diego,sticky', party(end));
    check('END nobody says the word, and she says nothing', seen.every((x) => !/\bjar\b/i.test(x.text) && x.who !== 'bajonka'), null);
    check('END the songs', (await songs()).filter((s) => s && s !== 'title').length > 0, null);
    report.songs = await songs();
    if (process.env.CH6_END_FIXTURE_OUT) { writeFileSync(process.env.CH6_END_FIXTURE_OUT, `${JSON.stringify(end, null, 2)}\n`); notes.push(`wrote ${process.env.CH6_END_FIXTURE_OUT}`); }
  } catch (err) {
    failures.push(err instanceof GameOverSignal ? `game over: ${err.where}` : `threw: ${err && err.stack ? err.stack : err}`);
    try { await d.shot('ch6_failure', { freeze: false }); } catch { /* the page may be gone */ }
  } finally {
    report.consoleErrors = game.consoleMessages.filter((m) => m.type === 'error').map((m) => m.text);
    for (const e of report.consoleErrors) failures.push(`console.error: ${e}`);
    for (const f of game.failures) failures.push(f);
    report.warnings = [...new Set(game.consoleMessages.filter((m) => m.type === 'warning').map((m) => m.text))].slice(0, 20);
    report.screenshots = d.screenshots;
    if (process.env.CH6_DUMP) writeFileSync(process.env.CH6_DUMP, JSON.stringify({ seen: d.seen, cards: d.cards, menus: d.menus, battleLog: d.battleLog }, null, 1));
    await game.close();
  }
  report.checks = checks.length;
  report.durationMs = Date.now() - startedAt;
  report.ok = failures.length === 0;
  process.stdout.write(`${JSON.stringify(report)}\n`);
  process.exit(report.ok ? 0 : 1);
}

main();
