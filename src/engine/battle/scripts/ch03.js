// Chapter 3's scripted battles (docs/chapters/CH03_DESIGN.md "Battles"), keyed by encounter `script`.
// Same shape as ch01.js and ch02.js: each entry is a factory returning a fresh hooks object. Pure module: no Phaser.
//
//   ch03_quiet_please  QUIET, PLEASE: the room's word, taught. A cart, two Silverfish, and the band counting letters
//   ch03_card_catalog  THE CARD CATALOG: optional. Every fourth round it is misfiled, and that is the opening
//   ch03_tantrum       THE SET: every input gets worse, the way Alibi said it would. It cannot be lost
//   ch03_great_tuber   THE GREAT TUBER: Diego alone. It gets bigger when it is hit. TALK
//   ch03_spill         THE SPILL: three Floor Units, and the grid taught. Sticky plays first
//   ch03_pane          The Smart Pane: rated for four-four. The first hum says what cracks are for
//   ch03_ice           THE ICE SCULPTURE: optional. It melts every round, and below a quarter it calves
//   ch03_thought_leader THE THOUGHT LEADER: optional. Pivot swaps what hurts him; Circle Back says it again, smaller
//   ch03_small_plates  SMALL PLATES: optional. Nothing that makes a sound, and nothing that can be hurt. TALK
//   ch03_dinner_service THE REINFORCED DOME: SHIELD against DONENESS. It only breaks on thirteen

import { hasStatus } from '../statuses.js';

/** Tutorial and help toasts are onboarding: beige (docs/STORY_BIBLE.md, "Lucky and the fourth wall"). */
const TIP = { tip: true };

/** `ch03_quiet_please`: a Squeaky Cart and two Silverfish. The cart squeaks first, and the band learns to count. */
function ch03_quiet_please() {
  let squeaked = false;
  let four = false;
  let eight = false;
  let taught = false;
  return {
    onStart(m) {
      m.text('The cart has one bad wheel. It is the loudest thing in the building. It knows.');
      m.toast('Every riff lights letters. STRUM lights one. TUNE puts one out.', TIP);
    },
    onTurnStart(m, actor) {
      // The cart's first turn is scripted: Squeak. The player watches the other side light the band's word.
      if (squeaked || actor.id !== 'squeaky_cart') return;
      squeaked = true;
      const t = m.rng.pick(m.targetable('party'));
      if (!t) return;
      m.act(actor.uid, { cmd: 'skill', skill: 'squeak', target: [t.uid] });
      if (!m.ended) m.text('The cart squeaks. That one is on the cart. It counts anyway.');
    },
    onNoise(m, letters) {
      if (!four && letters >= 4 && letters < 10) {
        four = true;
        m.toast('Ten letters is a Shush. Count them.', TIP);
      }
      if (!eight && letters >= 8 && letters < 10) {
        eight = true;
        const phoenix = m.find('phoenix');
        if (phoenix && m.isAlive(phoenix)) m.say('phoenix', 'My brain thinks she is standing up.', { portrait: 'phoenix_deadpan' });
        m.toast('Two letters left. The end of a round puts two out.', TIP);
      }
    },
    onShush(m) {
      if (taught) return;
      taught = true;
      m.toast('SHUSHED. RIFF and NOISE are closed until the end of the next round. The cart lost a turn too.', TIP);
      m.flags.shhTaught = true;
    },
  };
}

/** `ch03_card_catalog`: one big static enemy that calls Silverfish. Every fourth round it is misfiled: DAZED. */
function ch03_card_catalog() {
  const catalog = (m) => m.enemies().find((c) => c.id === 'card_catalog');
  return {
    onRound(m, n) {
      const c = catalog(m);
      if (n % 4 !== 0 || !c || !m.isAlive(c)) return;
      m.inflict(c, 'DAZED', 1, 'The Card Catalog is misfiled. It is looking for itself.');
    },
  };
}

/**
 * `ch03_tantrum`: THE SET. THE READING ROOM against all four, all controlled. Four rounds, then the finale. Lucky's
 * riffs cost more every round and Lucky will not tune, Diego steps on the fuzz and is out of tune for good, Phoenix
 * drags, and Warner's crash drifts off the lamp. Alibi writes it all down. It cannot be lost.
 */
export const SET_ROUNDS = 4;
/** How far Warner's crash lands off the lamp, by round (ms, early or late). From round 3 it is 180. */
export const SET_DRIFT = [60, 120, 180];
const ALIBI_MAX = 13;

function ch03_tantrum() {
  let fuzz = false;
  let diegoTurns = 0;
  let slipped = false;
  let broke = false;
  let done = false;
  let notedRound = 0;
  const room = (m) => m.enemies().find((c) => c.id === 'reading_room');
  /** Alibi writes something down: one note, thirteen at most, and the line once a round at most. */
  // One line a round, so the pile of notes reads as a pile. A line of its own (`always`) is never swallowed.
  const note = (m, line = 'Alibi writes something down.', always = false) => {
    if (done) return;
    const n = m.vars.alibiNotes || 0;
    if (n >= ALIBI_MAX) return;
    m.vars.alibiNotes = n + 1;
    m.emit({ type: 'stage', fx: 'note', id: 'alibi' });
    if (always || notedRound !== m.round) { notedRound = m.round; m.text(line); }
  };
  const finale = (m) => {
    if (done) return;
    // The crowd bank: 20, plus 5 for each timed action that landed on Warner's real crash, to a ceiling of 40.
    m.vars.crowdBank = (m.vars.crowdBank || 0) + Math.min(40, 20 + 5 * (m.onBeatCount || 0));
    done = true;
    m.suspendEnd = true;
    for (const c of m.party()) if (c.ko) m.revive(c, 1);
    m.emit({ type: 'word', word: 'krraaanng', who: 'lucky', level: 3, scripted: true });
    m.emit({ type: 'music', id: null, cut: true });
    m.emit({ type: 'wait', ms: 2000 });
    // The slip over the room's word tears off, all ten letters light at once, and the word runs off its own meter.
    m.emit({ type: 'stage', fx: 'slip' });
    m.emit({ type: 'noise', letters: 10, delta: 10, max: 10, source: 'finale', all: true });
    m.emit({ type: 'shush', word: 'SHHHHHHHHHHH', long: true, scripted: true });
    m.suspendEnd = false;
    m.finish('win');
  };
  return {
    onStart(m) {
      const r = room(m);
      if (r) r.minHp = 1; // it cannot fall before the finale
      m.drummerDrift = SET_DRIFT[0];
      m.vars.alibiNotes = 0;
    },
    onRound(m, n) {
      if (done) return;
      // Lucky's therapy session: every riff costs one more AMP each round, +0, +1, +2, +3.
      m.surcharge.lucky = Math.min(SET_ROUNDS - 1, n - 1);
      m.drummerDrift = SET_DRIFT[Math.min(SET_DRIFT.length - 1, n - 1)];
      const warner = m.find('warner');
      if (n === 2 && warner && m.isAlive(warner)) {
        m.text('The lamp says one thing. Warner says another. Warner is the one holding sticks.');
        // Hold the Beat fails from here: the room's Shuffle lands, and the first time it does the room says so.
        warner.traits.holdTheBeat = false;
      }
      // A round Lucky starts with nothing to pay for anything goes in the notepad.
      const lucky = m.find('lucky');
      if (lucky && m.isAlive(lucky) && m.riffMenu(lucky.uid).every((e) => e.disabled)) {
        if (!broke) { broke = true; m.text('Lucky has nothing left but volume.'); }
        note(m);
      }
    },
    onTurnStart(m, actor) {
      if (done || actor.id !== 'diego') return;
      // Every third turn of his is lost.
      diegoTurns += 1;
      if (diegoTurns % 3 !== 0) return;
      actor.acted = true;
      m.emit({ type: 'skip', who: actor.uid, reason: 'EAST' });
      m.text('Diego is looking east.');
      note(m);
    },
    onAction(m, actor, a) {
      if (done) return;
      if (actor.id === 'reading_room') {
        if (a.skill === 'shuffle' && m.round >= 2 && !slipped) { slipped = true; m.text('Warner is not holding the beat. The beat is holding Warner.'); }
        return;
      }
      if (actor.side !== 'party') return;
      if (actor.id === 'diego' && !fuzz) {
        // His first action steps on the pedal. He is OUT OF TUNE from here and nothing cures it.
        fuzz = true;
        m.emit({ type: 'anim', who: 'diego', key: 'attack' });
        m.emit({ type: 'word', word: 'click', who: 'diego', level: 2, scripted: true });
        m.text('Diego steps on the fuzz. It covers everything. It covers the notes.');
        m.pin(actor, 'OUT_OF_TUNE', 'It is not that kind of out of tune.');
        m.noBandBonus = true; // Nice Phrasing never gets its bonus
      }
      if (a.cmd === 'riff' && a.timing === 'off') note(m);
      else if ((m.actionStats.misses || 0) > 0) note(m);
    },
    onBajonka(m) {
      // Wasted the way everything else is: the room was reading anyway, and Alibi saw the lights come back on.
      note(m, 'Alibi watches the lights come back on. He writes something down.', true);
    },
    onRoundEnd(m, n) {
      if (n >= SET_ROUNDS) finale(m);
    },
    onWipe(m) {
      if (done) return;
      m.text('The room waits. Everybody gets back up.');
      for (const c of m.party()) if (c.ko) m.revive(c, 1);
      m.wipeFired = false;
    },
  };
}

/**
 * `ch03_great_tuber`: thirteen potatoes agreeing, against Diego alone. No HP: a bar, INSECURITY, won at 0 and lost
 * at 200. A hit is the mistake: it internalizes, the bar climbs and it grows a size. TALK brings it down, Hold Space
 * holds it, Positive Vibration and a raw potato take a little off, and VERSATILE finishes it at 40 or less.
 * Its turn: when nothing has reached it since its last one, it Spirals (+10). When Diego has talked to it, hit it or
 * reached it with his kit, it listens instead. A miss already costs 10; it does not cost a Spiral too, so a player
 * who guesses still gets there (docs/chapters/CH03_DESIGN.md, the Great Tuber's tuning).
 */
export const TUBER = { hit: 15, wordHit: 30, shush: 15, vibration: 10, potato: 20, chatter: 6, chatterBig: 8, hold: 2 };
const SIZES = ['small', 'medium', 'large'];
/** The song's `thin` level at each size: seven voices, then ten, then all thirteen (ch03_great_tuber). */
const SIZE_THIN = { small: 6, medium: 3, large: 0 };

function ch03_great_tuber() {
  let hits = 0;
  let done = false;
  // Whether anything reached it since its last turn. The argument before the fight counts: its first turn listens.
  let reached = true;
  const tuber = (m) => m.enemies().find((c) => c.id === 'great_tuber');
  const grow = (m, t) => {
    const i = SIZES.indexOf(t.form || 'small');
    if (i >= 0 && i < SIZES.length - 1) {
      m.transform(t.uid, { form: SIZES[i + 1] });
      m.emit({ type: 'music', thin: SIZE_THIN[SIZES[i + 1]] });
    }
  };
  return {
    onStart(m) {
      const t = tuber(m);
      if (!t) return;
      t.form = 'small';
      m.emit({ type: 'music', thin: SIZE_THIN.small });
      // Diego's first action is a STRUM, out of habit, before the first round: the window opens on what it did.
      const diego = m.find('diego');
      if (!diego || !m.isAlive(diego)) return;
      m.act(diego.uid, { cmd: 'strum', target: t.uid, scripted: true });
      if (m.ended) return;
      m.say('diego', 'Whoa. Sorry. It internalizes everything, man.', { portrait: 'diego_panic' });
      m.toast('Hitting it makes it bigger. TALK.', TIP);
    },
    onTurnStart(m, actor) {
      if (actor.id === 'great_tuber') {
        if (done || !reached) return; // nothing reached it: the AI Spirals
        reached = false;
        actor.acted = true;
        m.text('It is listening.');
        return;
      }
    },
    onBarHit(m, t, hit) {
      if (done) return;
      hits += 1;
      reached = true;
      m.text('It internalizes that.');
      grow(m, t);
      m.changeBar(t, hit.source === 'noise' ? TUBER.wordHit : TUBER.hit, { by: hit.by, source: 'hit' });
    },
    onAction(m, actor, a) {
      if (done || actor.id !== 'diego') return;
      const t = tuber(m);
      if (!t || t.barDone) return;
      if (a.cmd === 'talk') reached = true;
      if (a.cmd === 'riff' && a.riff === 'hold_space' && a.target === t.uid) {
        reached = true;
        t.bar.held = TUBER.hold;
        m.text('It has room to feel things now. It stops climbing.');
      } else if (a.cmd === 'riff' && a.riff === 'positive_vibration' && a.target === t.uid) {
        reached = true;
        m.changeBar(t, -TUBER.vibration, { by: actor, source: 'vibration' });
      } else if (a.cmd === 'riff' && a.riff === 'raw_potato') {
        reached = true;
        m.text('Diego eats a raw potato in front of the Great Tuber. It has never felt so chosen.');
        m.changeBar(t, -TUBER.potato, { by: actor, source: 'potato' });
      }
    },
    onTalk(m, actor, t, res) {
      // The last line is the comic's, and it is too long for one box: the rest of it, as he throws his hands up.
      if (res.finishing) m.say('diego', 'Stop letting the Vanguard dictate your culinary self-worth!', { portrait: 'diego_panic' });
    },
    onShush(m) {
      const t = tuber(m);
      if (!t || t.barDone) return;
      m.text('It thinks she means it.');
      m.changeBar(t, TUBER.shush, { source: 'shush' });
    },
    onRoundEnd(m) {
      const t = tuber(m);
      const diego = m.find('diego');
      if (done || !t || t.barDone || !diego || !m.isAlive(diego) || t.bar.value <= 100) return;
      // Chatter: thirteen voices, all of them worried. It costs Diego a little every round the bar is over 100.
      const pct = t.form === 'large' ? TUBER.chatterBig : TUBER.chatter;
      m.text('Thirteen voices. All of them are worried.');
      m.damage(diego, Math.max(1, Math.floor((diego.maxHp * pct) / 100)), { source: 'chatter', by: t.uid });
    },
    onBarWin(m) {
      if (done) return;
      done = true;
      // Never hitting it: the only hit of the fight was the one he did not choose.
      if (hits <= 1) m.flags.ch03_tuberFlawless = true;
      m.emit({ type: 'anim', who: 'diego', key: 'win' });
      m.emit({ type: 'music', id: null, cut: true });
      m.finish('win');
    },
    onBarLose(m) {
      if (done) return;
      done = true;
      m.text('The Great Tuber spirals. It fills Young Adult.');
      m.finish('lose');
    },
  };
}

// ---- the mansion (docs/chapters/CH03_DESIGN.md, part two) --------------------------------------------------------

/** TARGETED on every band member standing, for a hit that is coming for all of them (Calve, SEAR). */
function markAll(m) {
  for (const p of m.living('party')) if (!hasStatus(p, 'TARGETED')) m.inflict(p, 'TARGETED', 0);
}
function unmarkAll(m) {
  for (const p of m.party()) if (hasStatus(p, 'TARGETED')) m.cure(p, 'TARGETED');
}

/** Sticky's first bar, by how many accents landed (ch03_spill). */
export const FIRST_BAR = { 5: 'Thirteen. On its feet.', 3: 'It falls down the stairs. It lands.', 1: 'It falls down the stairs.' };

/**
 * `ch03_spill`: three Floor Units in a line, and the grid's tutorial. Sticky plays first in round 1 whatever the roll
 * says, and what his first bar did is said by how many accents landed.
 */
function ch03_spill() {
  let firstBar = false;
  let swung = false;
  return {
    onStart(m) {
      m.text('Three floor units. One stain. They form a line.');
      m.toast("Sticky's THIRTEEN-EIGHT. Pick it, then tap the bright pips: THREE, THREE, THREE, TWO, TWO.", TIP);
    },
    onRound(m, n) {
      if (n === 2) m.toast('Lucky is in a collar. SLIME is closed. The guitar is not.', TIP);
      if (n !== 1) return;
      const sticky = m.find('sticky');
      if (!sticky || !m.isAlive(sticky) || m.order[0] === sticky.uid) return;
      m.order = [sticky.uid, ...m.order.filter((u) => u !== sticky.uid)];
      m.emit({ type: 'setlist', order: m.getTurnOrder() });
    },
    onGrid(m, actor, res) {
      if (firstBar || actor.id !== 'sticky') return;
      firstBar = true;
      m.text(res.landed >= 5 ? FIRST_BAR[5] : res.landed >= 3 ? FIRST_BAR[3] : FIRST_BAR[1]);
      m.toast('Every accent is a hit. The first one is free.', TIP);
    },
    onAction(m, actor, a) {
      if (swung || actor.id !== 'lucky' || a.cmd !== 'riff' || a.riff !== 'guitar_swing') return;
      swung = true;
      m.toast("The crash is step one now. Swing on Sticky's CLANG.", TIP);
    },
  };
}

/** `ch03_pane`: the Smart Pane and a Floor Unit. The first hit it hums back says what Sticky's accents are for. */
function ch03_pane() {
  let taught = false;
  return {
    onDampened(m, target) {
      if (taught || target.id !== 'smart_pane') return;
      taught = true;
      m.toast("The pane is rated for four-four. Sticky's accents crack it. Then everyone else can hit it.", TIP);
    },
  };
}

/**
 * `ch03_ice`: a bust of Laserstein, melting (5% of its HP at the end of every round, never below 1, and it cannot do
 * anything about that). Below a quarter it leans over the band, and its next turn is Calve, PHYS 150 on all. Then it
 * takes one ordinary turn before it leans again.
 */
function ch03_ice() {
  let leaning = false;
  let rest = 0;
  return {
    onStart(m) {
      const ice = m.enemies().find((c) => c.id === 'ice_sculpture');
      if (ice) m.pin(ice, 'MELTING', 'It is melting. It cannot do anything about that.');
      m.text('A bust of Laserstein, in ice. It is melting. It cannot do anything about that.');
    },
    onTurnStart(m, actor) {
      if (actor.id !== 'ice_sculpture') return;
      if (leaning) {
        leaning = false;
        rest = 1;
        const all = m.living('party').map((p) => p.uid);
        unmarkAll(m);
        if (all.length) m.act(actor.uid, { cmd: 'skill', skill: 'calve', target: all });
        else actor.acted = true;
        return;
      }
      if (rest > 0) { rest -= 1; return; }
      if (actor.hp * 4 >= actor.maxHp) return;
      leaning = true;
      actor.acted = true;
      m.emit({ type: 'anim', who: actor.uid, key: 'lock' });
      m.text('The Ice Sculpture leans over the band. Something big is about to come off it.');
      markAll(m);
    },
    onDefeat(m, uid) {
      if (String(uid).startsWith('ice_sculpture')) unmarkAll(m);
    },
  };
}

/**
 * `ch03_thought_leader`: one man rehearsing. Pivot swaps what he is weak to and what he resists, and says which.
 * Circle Back plays his last move again at half: the keynote at half its power, the question for two rounds instead
 * of three, and a pivot pivots back. Beaten, he pays two Green Drinks; talked down, three.
 */
function ch03_thought_leader() {
  let last = null;
  const pivot = (m, actor) => {
    const w = actor.weak;
    actor.weak = actor.resist;
    actor.resist = w;
    const names = (l) => l.join(' and ') || 'nothing';
    m.text(`${names(actor.weak)} gets through now. ${names(actor.resist)} does not.`);
  };
  return {
    onAction(m, actor, a) {
      if (actor.id !== 'thought_leader' || a.cmd !== 'skill') return;
      if (a.skill === 'pivot') { pivot(m, actor); last = 'pivot'; return; }
      if (a.skill !== 'circle_back') { last = a.skill; return; }
      if (last === 'pivot') { pivot(m, actor); return; }
      if (last === 'ask_me_anything') {
        const t = m.rng.pick(m.targetable('party'));
        if (t) m.inflict(t, 'HECKLED', 2, `He answers ${t.name} again.`);
        return;
      }
      const keynote = m.moveFor(actor, 'keynote');
      if (keynote) m.applyMove(actor, { ...keynote, pow: Math.floor(keynote.pow / 2) }, m.targetable('party'), 'skill');
    },
    onLeave(m, uid, how) {
      if (how !== 'walk' || !String(uid).startsWith('thought_leader')) return;
      m.bonusDrops.push('green_drink', 'green_drink', 'green_drink');
    },
  };
}

/**
 * `ch03_small_plates`: three canapés on tray 6, against Lucky, Phoenix and Diego in turtlenecks. Everything that makes
 * a sound is locked (the encounter's `locks`), and nothing here can lose HP: it is won by talking each one off the tray.
 */
function ch03_small_plates() {
  return {
    onStart(m) {
      for (const c of m.enemies()) c.minHp = c.maxHp;
      m.toast('Nothing that makes a sound. TALK, TUNE, ITEM, and the riffs with no frequency, are open.', TIP);
    },
  };
}

/**
 * `ch03_dinner_service`: THE REINFORCED DOME. SHIELD (the dome's HP) falls; DONENESS rises 7 at the end of every round
 * while an emitter is lit, and at 100 the fight is lost. Laserstein plays last and serves a course; the next one is
 * on the SETLIST. Shannon heckles once a round, after Sticky's first action. The dome only breaks on thirteen.
 */
export const DOME = { rise: 7, turnUp: 6, fall: 15, hold: 2, truffle: 20, mercyRound: 4, mercyAccents: 6, replateFrom: 12, replateEvery: 4 };
export const COURSES = { amuse: 'AMUSE-BOUCHE', sorbet: 'SORBET', pairing: 'THE PAIRING', truffle: 'THE TRUFFLE', turn_up: 'TURN IT UP', sear: 'SEAR', sweep: 'THE SWEEP' };
const OPENING = ['amuse', 'sorbet', 'pairing', 'sorbet', 'truffle', 'sorbet', 'turn_up', 'sear', 'sweep'];
const CYCLE = ['turn_up', 'sear', 'sweep'];
/** The course Laserstein serves in round `n`. The schedule never slips: a course he loses is gone. */
export function domeCourse(n) {
  return n <= OPENING.length ? OPENING[Math.max(1, n) - 1] : CYCLE[(n - OPENING.length - 1) % CYCLE.length];
}
/** Rounds in which he re-plates two canapés, on top of the course. */
export function domeReplates(n) {
  return n >= DOME.replateFrom && n % DOME.replateEvery === 0;
}
/** Shannon's notes, in order. The first is the comic's and is said once; then she goes around the band. */
export const HECKLES = [
  { who: 'sticky', line: "Oh god, it's terrible! Where's the melody?! I'm begging you to just play Joni Mitchell!" },
  { who: 'lucky', line: 'Lucky! You are indicating! Stop SHOWING me angry!' },
  { who: 'phoenix', line: 'Phoenix! I can see you thinking! Think on your own time!' },
  { who: 'diego', line: 'Diego! Lovely! Do less!' },
  { who: 'sticky', line: 'The robot is upstaging the rotisserie!' },
];
const PLATES = [['canape_beet', 'canape_radish'], ['canape_pea', 'canape_beet'], ['canape_radish', 'canape_pea']];

function ch03_dinner_service() {
  let done = false;
  let doneness = 0;
  let downAt = 0; // the round the last emitter went out (0 while one is lit)
  let fell = false; // the outage's 15 has come off
  let hole = false; // the Truffle walked: his next course is missing
  let seared = false; // SEAR was announced: the sweep is armed
  let servedOnce = false;
  let stickyTold = false;
  let heckledRound = 0;
  let heckle = 0;
  let plate = 0;
  let twoThirds = false;
  let oneThird = false;
  const dome = (m) => m.enemies().find((c) => c.id === 'the_dome');
  const lit = (m) => m.living('enemy').filter((c) => c.id === 'laser_emitter');
  const label = (n) => `NEXT: ${COURSES[domeCourse(n)]}`;
  const note = (m, n, struck = false) => m.setSetlistNote({ text: label(n), struck });

  const lose = (m) => {
    if (done) return;
    done = true;
    m.text('Dinner is served.');
    m.finish('lose');
  };
  const setDoneness = (m, v) => {
    doneness = Math.max(0, Math.min(100, Math.round(v)));
    m.setStageBar('right', { value: doneness });
    if (doneness >= 100) lose(m);
  };

  // SHIELD at 0: Lucky's Power Chord, forced, at full size. The fight ends on the shockwave and no sting plays.
  const finale = (m) => {
    if (done) return;
    done = true;
    m.suspendEnd = true;
    m.setStageBar('left', { value: 0 });
    const lucky = m.find('lucky');
    if (lucky && lucky.ko) m.revive(lucky, 1);
    m.emit({ type: 'anim', who: 'lucky', key: 'riff' });
    m.text('Lucky: Power Chord!');
    m.emit({ type: 'word', word: 'krraaanng', who: 'lucky', level: 3, scripted: true });
    m.emit({ type: 'music', id: null, cut: true });
    const d = dome(m);
    if (d && m.isAlive(d)) { d.minHp = 0; m.damage(d, d.hp, { scripted: true, source: 'script', by: 'lucky' }); }
    m.emit({ type: 'stage', fx: 'shockwave' });
    m.suspendEnd = false;
    m.finish('win');
  };

  // Damage to the dome is damage to SHIELD. The background cracks at two thirds and at one third.
  const shield = (m) => {
    const d = dome(m);
    if (!d || done) return;
    m.setStageBar('left', { value: d.hp <= 1 ? 0 : d.hp });
    if (!twoThirds && d.hp * 3 <= d.maxHp * 2) {
      twoThirds = true;
      m.emit({ type: 'background', id: 'dining_hall_crack1' });
      m.say('laserstein', 'That glass is rated for artillery.');
      m.say('lucky', "It's not rated for him.", { portrait: 'lucky_rage' });
    }
    if (!oneThird && d.hp * 3 <= d.maxHp) {
      oneThird = true;
      m.emit({ type: 'background', id: 'dining_hall_crack2' });
      m.say('shannon', 'Better! Whatever that is, do it AGAIN!');
    }
    if (d.hp <= 1) finale(m);
  };

  // Once a round, after Sticky's first action, Shannon has a note for somebody who is standing.
  const heckleNext = (m) => {
    for (let tries = 0; tries < HECKLES.length; tries++) {
      const h = HECKLES[heckle];
      heckle = heckle >= HECKLES.length - 1 ? 1 : heckle + 1;
      const who = m.find(h.who);
      if (!who || !m.isAlive(who)) continue;
      m.say('shannon', h.line);
      m.inflict(who, 'HECKLED', 3);
      return;
    }
  };

  const spawnPlates = (m) => {
    const standing = m.living('enemy').filter((c) => c.id.startsWith('canape_')).length;
    const ids = PLATES[plate % PLATES.length].slice(0, Math.max(0, 2 - standing));
    plate += 1;
    for (const id of ids) m.spawn(id);
    return ids.length;
  };

  // Laserstein's turn: the course on the schedule, unless it is missing from the menu.
  const serve = (m, chef) => {
    const n = m.round;
    const c = domeCourse(n);
    if (hole) {
      hole = false;
      seared = false;
      unmarkAll(m);
      m.text('Laserstein reads the menu. There is a hole in the menu.');
    } else {
      m.emit({ type: 'anim', who: chef.uid, key: 'attack' });
      m.text(`Laserstein: ${COURSES[c]}.`);
      if (c === 'amuse') {
        if (spawnPlates(m)) m.text('Two canapés join the audience.');
      } else if (c === 'sorbet') {
        m.text('It cleanses the palate. Nothing else happens.');
      } else if (c === 'pairing') {
        m.spawn({ id: 'sommelier_drone', stats: { hp: 200 } });
        m.text('A Sommelier Drone joins the audience. It has a recommendation.');
      } else if (c === 'truffle') {
        m.spawn('truffle');
        m.text('The Truffle is wheeled out under a cloche. It has opinions about the room.');
      } else if (c === 'turn_up') {
        m.text('The rotisserie turns faster.');
        setDoneness(m, doneness + DOME.turnUp);
      } else if (c === 'sear') {
        seared = true;
        m.text('The lasers come up and aim at the stage.');
        markAll(m);
        m.toast('Next round the lasers sweep the stage. Whoever TUNEs is not where they land.', TIP);
      } else if (c === 'sweep') {
        const standing = m.living('party');
        const hit = standing.filter((p) => !p.tuning);
        unmarkAll(m);
        if (!seared) m.text('Nothing was aimed. The lasers stay down.');
        else {
          const move = m.moveFor(chef, 'sweep');
          m.text(move.text);
          if (hit.length) m.applyMove(chef, move, hit, 'skill');
          if (hit.length < standing.length) m.text('It goes over whoever was tuning.');
        }
        seared = false;
      }
    }
    if (!done && domeReplates(n) && spawnPlates(m)) m.text('He re-plates. Two more canapés.');
    if (!done) note(m, n + 1);
  };

  return {
    onStart(m) {
      const d = dome(m);
      if (d) d.minHp = 1;
      m.setStageBar('left', { label: 'SHIELD', value: d ? d.hp : 0, max: d ? d.maxHp : 1, color: 'white' });
      m.setStageBar('right', { label: 'DONENESS', value: 0, max: 100, color: 'orange' });
      // Lucky's burst at the curtain reached Diego and Sticky.
      for (const id of ['diego', 'sticky']) { const c = m.find(id); if (c && m.isAlive(c)) m.inflict(c, 'COATED', 3); }
      m.text('Laserstein stands behind the table. He is not on the menu.');
    },
    onRound(m, n) {
      if (done) return;
      if (n === 1) m.toast('SPLATTER coats a bandmate. A coated bandmate can Sync.', TIP);
      // Both emitters out for two whole rounds: they reboot, at full HP.
      if (downAt && n >= downAt + DOME.hold + 1 && !lit(m).length) {
        downAt = 0;
        fell = false;
        m.spawn('laser_emitter');
        m.spawn('laser_emitter');
        m.text('The emitters reboot. The rotisserie turns again.');
      }
      note(m, n, hole);
    },
    onTurnStart(m, actor) {
      if (done) return;
      if (actor.id === 'the_dome') { actor.acted = true; return; }
      if (actor.id === 'sticky' && !stickyTold) { stickyTold = true; m.toast('The dome is rated for four-four. Crack it.', TIP); }
      if (actor.id !== 'laserstein') return;
      actor.acted = true;
      serve(m, actor);
    },
    onSkip(m, actor) {
      // Served: he reads, and the course he would have served is gone. The schedule does not slip.
      if (done || actor.id !== 'laserstein') return;
      if (domeCourse(m.round) === 'sear' || domeCourse(m.round) === 'sweep') { seared = false; unmarkAll(m); }
      note(m, m.round + 1, hole);
    },
    onAction(m, actor, a) {
      if (done || actor.side !== 'party') return;
      // A heckled member who TUNEs takes the note.
      if (a.cmd === 'tune' && hasStatus(actor, 'HECKLED')) {
        m.cure(actor, 'HECKLED');
        m.inflict(actor, 'NOTED', 3, `${actor.name} takes the note.`);
      }
      shield(m);
      if (done) return;
      if (actor.id === 'sticky' && heckledRound !== m.round) { heckledRound = m.round; heckleNext(m); }
    },
    onDefeat(m, uid) {
      if (done) return;
      if (String(uid).startsWith('laser_emitter') && !lit(m).length && !downAt) {
        downAt = m.round;
        m.text('Both emitters are out. The rotisserie stops.');
      }
    },
    onLeave(m, uid, how) {
      if (done || !String(uid).startsWith('truffle') || how !== 'walk') return;
      m.text('It does not look back. It was never facing anyone.');
      hole = true;
      note(m, m.round, true);
      setDoneness(m, doneness - DOME.truffle);
    },
    onBajonka(m, t) {
      if (done || t.id !== 'laserstein') return;
      note(m, m.round, true);
      if (!servedOnce) { servedOnce = true; m.say('shannon', 'Finally. A professional.'); }
    },
    onRoundEnd(m, n) {
      if (done) return;
      if (lit(m).length) setDoneness(m, doneness + DOME.rise);
      else if (!fell) {
        fell = true;
        m.text('The rotisserie slows. DONENESS comes down.');
        setDoneness(m, doneness - DOME.fall);
      }
      if (done) return;
      // The mercy: a band that has not found the count by round 4 hears it, and the window widens.
      if (n === DOME.mercyRound && !m.gridMercy && (m.gridAccents || 0) < DOME.mercyAccents) {
        m.gridMercy = true;
        m.say('shannon', "It's THREE, THREE, THREE, TWO, TWO! COUNT IT!");
      }
    },
  };
}

export const CH03_SCRIPTS = {
  ch03_quiet_please, ch03_card_catalog, ch03_tantrum, ch03_great_tuber,
  ch03_spill, ch03_pane, ch03_ice, ch03_thought_leader, ch03_small_plates, ch03_dinner_service,
};
export default CH03_SCRIPTS;
