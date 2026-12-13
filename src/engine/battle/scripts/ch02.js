// Chapter 2's scripted battles (docs/chapters/CH02_DESIGN.md "Battles"), keyed by encounter `script`.
// Same shape as ch01.js: each entry is a factory returning a fresh hooks object. Pure module: no Phaser.
//
//   ch02_welcome     THE WELCOME COMMITTEE: the first fight as four, and where the beat is taught
//   ch02_toll_booth  THE TOLL BOOTH: optional; Diego hides from a toll AUTHORITY
//   ch02_monsters    THE SET, "Monsters": the fuzz pedal, the leg, the crowd bank; cannot be lost
//   ch02_riot_solo   the boss. The one rule: Lucky only hits hard on Warner's crash.

/** Tutorial and help toasts are onboarding: beige (docs/STORY_BIBLE.md, "Lucky and the fourth wall"). */
const TIP = { tip: true };

/** True for an action that was a timed riff landed on the crash. */
const onCrash = (action) => action && action.cmd === 'riff' && action.timing === 'on';

/**
 * The beat lesson, shared by whichever fight the player meets Warner's Crash in first (the Welcome, or the Toll
 * Booth if they clipped it): three toasts keyed on `flags.beatTaught`.
 */
function beatLesson() {
  let told = false;
  return {
    turn(m, actor) {
      if (told || m.flags.beatTaught || actor.id !== 'warner' || actor.auto) return;
      told = true;
      m.toast("Warner's CRASH is timed. Pick it, then confirm on the cymbal.", TIP);
    },
    action(m, actor, action) {
      if (m.flags.beatTaught || !onCrash(action)) return;
      m.flags.beatTaught = true;
      m.text('Right on the one.');
      m.toast('On the crash is always a crit. Off it never is.', TIP);
    },
  };
}

/** `ch02_welcome`: two Sprinkler Drones and a Scarecrow Unit against all four, all controlled. */
function ch02_welcome() {
  const lesson = beatLesson();
  return {
    onStart(m) {
      m.text('The irrigation rig wakes up. It has been told about you.');
      m.toast('Four of you now. The SETLIST shows who is up.', TIP);
    },
    onTurnStart(m, actor) { lesson.turn(m, actor); },
    onAction(m, actor, action) { lesson.action(m, actor, action); },
    onRound(m, n) {
      const phoenix = m.find('phoenix');
      if (n === 2 && phoenix && m.isAlive(phoenix) && (phoenix.status || []).some((s) => s.id === 'MELTING')) {
        m.toast('Phoenix is dripping. ITEM, Tupperware.', TIP);
      }
    },
  };
}

/** `ch02_toll_booth`: one enemy, HP 520. NO VISA: Diego hides until a bandmate lands a hit on the crash. */
function ch02_toll_booth() {
  const lesson = beatLesson();
  let out = false;
  const comeOut = (m, line) => {
    if (out) return;
    out = true;
    if (m.rally('diego')) m.say('diego', line);
  };
  return {
    onStart(m) {
      m.say('toll', 'PLEASE HAVE YOUR DEMOGRAPHIC READY.');
      const diego = m.find('diego');
      if (diego && m.isAlive(diego)) {
        m.say('diego', "No visa, man. It's a toll AUTHORITY.", { portrait: 'diego_panic' });
        m.inflict(diego, 'HIDING');
      } else out = true;
    },
    onTurnStart(m, actor) { lesson.turn(m, actor); },
    onAction(m, actor, action) {
      lesson.action(m, actor, action);
      if (onCrash(action)) comeOut(m, "Okay. Okay. It's a booth.");
    },
    // A player who never finds the crash still gets their guitarist back.
    onRound(m, n) { if (n === 5) comeOut(m, "...It's still just a booth, huh."); },
    onDefeat(m, who) {
      const c = m.find(who);
      if (!c || c.side !== 'enemy') return;
      m.text('The gate arm comes off. The till opens.');
      m.bonusMoney = m.moneyTaken || 0; // the till gives back whatever Exact Change took
      m.flags.tollClipped = true;
    },
  };
}

/**
 * `ch02_monsters`: THE SET. One enemy, THE PIT. It always runs three rounds: the fuzz pedal after the first action,
 * a clipboard in the mud on round 2, the leg on round 3, and the beams groaning at the end of it. THE PIT cannot go
 * down before the leg has crossed the stage. Cannot be lost: a wipe stands everyone back up at 1 HP.
 */
function ch02_monsters() {
  let fuzz = false;
  let leg = false;
  let done = false;
  const pit = (m) => m.enemies().find((c) => c.id === 'the_pit');
  const bank = (m) => {
    // The crowd bank: 40, plus 5 for each timed action that landed on the crash, to a ceiling of 60. No meter on screen.
    const n = m.onBeatCount || 0;
    m.vars.setOnBeat = n;
    m.vars.crowdBank = (m.vars.crowdBank || 0) + Math.min(60, 40 + 5 * n);
    m.flags.setPlayed = true;
  };
  const finale = (m) => {
    if (done) return;
    done = true;
    m.suspendEnd = true;
    m.emit({ type: 'stage', fx: 'dust' });
    m.text('The beams groan. Dust comes down.');
    for (const c of m.party()) if (c.ko) m.revive(c, 1);
    bank(m);
    const p = pit(m);
    m.suspendEnd = false;
    if (p && m.isAlive(p)) { p.minHp = 0; m.damage(p, p.hp, { scripted: true, source: 'script' }); }
    if (!m.ended) m.finish('win');
  };
  return {
    onStart(m) {
      const p = pit(m);
      if (p) p.minHp = 1; // the leg comes first
    },
    onAction(m, actor) {
      if (fuzz || done || actor.side !== 'party') return;
      fuzz = true;
      m.emit({ type: 'anim', who: 'diego', key: 'attack' });
      m.emit({ type: 'word', word: 'click', who: 'diego', level: 2, scripted: true });
      m.text('Diego steps on the fuzz.');
      const p = pit(m);
      if (p && m.isAlive(p)) m.damage(p, 60, { scripted: true, source: 'script' });
      m.text('The sound hits the room like weather. The pit opens.');
    },
    onRound(m, n) {
      if (done) return;
      if (n === 2) m.text('A clipboard goes into the mud. Nobody mourns it.');
      if (n === 3 && !leg) {
        leg = true;
        m.emit({ type: 'stage', fx: 'leg' });
        m.text("Lucky's leg crosses the stage and turns a knob. Lucky does not look down.");
        for (const c of m.living('party')) m.changeAmp(c, 4);
        const p = pit(m);
        if (p) p.minHp = 0; // from here the pit can go over
      }
      if (n === 4) finale(m);
    },
    onDefeat(m, who) {
      const c = m.find(who);
      if (done || !c || c.side !== 'enemy') return;
      done = true;
      m.emit({ type: 'stage', fx: 'dust' });
      m.text('The beams groan. Dust comes down.');
      bank(m);
    },
    onWipe(m) {
      if (done) return;
      m.text('The pit holds the band up.');
      for (const c of m.party()) if (c.ko) m.revive(c, 1);
      m.wipeFired = false; // it can happen again; the set still ends on its own count
    },
  };
}

/**
 * `ch02_riot_solo`: three Riot Drones. Diego starts HIDING and Phoenix CONFUSED; Warner is AUTO and does not stop.
 * Each GUITAR SWING on the crash adds a GROOVE: one brings Phoenix back, three (or the first drone destroyed) bring
 * Diego back. A player who never finds the crash gets Phoenix on round 3 and Diego on round 6 anyway.
 */
function ch02_riot_solo() {
  let groove = 0;
  let phoenixBack = false;
  let diegoBack = false;
  const backPhoenix = (m) => {
    if (phoenixBack) return;
    phoenixBack = true;
    if (m.rally('phoenix')) m.say('phoenix', "...Oh. It's in four.", { portrait: 'phoenix_glasses_push' });
  };
  const backDiego = (m) => {
    if (diegoBack) return;
    diegoBack = true;
    if (m.rally('diego')) m.say('diego', 'That was actually a really nice phrasing, man.', { portrait: 'diego_peace' });
  };
  return {
    onStart(m) {
      const diego = m.find('diego');
      const phoenix = m.find('phoenix');
      const lucky = m.find('lucky');
      if (diego && m.isAlive(diego)) {
        m.say('diego', 'Whoa. Bad vibes. No visa.', { portrait: 'diego_panic' });
        m.inflict(diego, 'HIDING');
      } else diegoBack = true;
      if (phoenix && m.isAlive(phoenix)) {
        m.say('phoenix', 'My brain thinks we missed a time signature change.', { portrait: 'phoenix_baffled' });
        m.inflict(phoenix, 'CONFUSED');
      } else phoenixBack = true;
      m.text('Warner does not stop.');
      if (lucky && m.isAlive(lucky)) m.inflict(lucky, 'BRISTLING', 3);
      // GUITAR SWING is learned here, on the spot, and kept (riffs.json `flag`).
      m.flags.guitarSwing = true;
      m.toast("GUITAR SWING. Confirm on Warner's crash.", TIP);
      m.emit({ type: 'groove', value: 0, max: 3 });
    },
    onAction(m, actor, action) {
      if (actor.side !== 'party' || !onCrash(action)) return;
      groove = Math.min(3, groove + 1);
      m.emit({ type: 'groove', value: groove, max: 3 });
      if (groove >= 1) backPhoenix(m);
      if (groove >= 3) backDiego(m);
    },
    onRound(m, n) {
      // Mercy: the fight is then long and honest, and it can still be lost.
      if (n === 3) backPhoenix(m);
      if (n === 6) backDiego(m);
    },
    onDefeat(m, who) {
      const c = m.find(who);
      if (!c || c.side !== 'enemy') return;
      m.emit({ type: 'word', word: 'smash', who: 'lucky', level: 2, scripted: true });
      m.text('It comes apart on the one.');
      if (m.living('enemy').length === 0) {
        m.text('The song ends on a wall of feedback.');
        m.emit({ type: 'sfx', name: 'feedback' });
        m.emit({ type: 'music', id: null });
        m.flags.riotWon = true;
      } else backDiego(m);
    },
  };
}

export const CH02_SCRIPTS = { ch02_welcome, ch02_toll_booth, ch02_monsters, ch02_riot_solo };
export default CH02_SCRIPTS;
