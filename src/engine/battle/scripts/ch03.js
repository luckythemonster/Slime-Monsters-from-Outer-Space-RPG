// Chapter 3's scripted battles (docs/chapters/CH03_DESIGN.md "Battles"), keyed by encounter `script`.
// Same shape as ch01.js and ch02.js: each entry is a factory returning a fresh hooks object. Pure module: no Phaser.
//
//   ch03_quiet_please  QUIET, PLEASE: the room's word, taught. A cart, two Silverfish, and the band counting letters
//   ch03_card_catalog  THE CARD CATALOG: optional. Every fourth round it is misfiled, and that is the opening
//   ch03_tantrum       THE SET: every input gets worse, the way Alibi said it would. It cannot be lost
//   ch03_great_tuber   THE GREAT TUBER: Diego alone. It gets bigger when it is hit. TALK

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

export const CH03_SCRIPTS = { ch03_quiet_please, ch03_card_catalog, ch03_tantrum, ch03_great_tuber };
export default CH03_SCRIPTS;
