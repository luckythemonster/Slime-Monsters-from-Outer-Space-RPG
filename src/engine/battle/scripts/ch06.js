// Chapter 6's scripted battles (docs/chapters/CH06_DESIGN.md "Battles"), keyed by encounter `script`.
// Same shape as ch01.js to ch05.js: each entry is a factory returning a fresh hooks object. Pure module: no Phaser.
//
//   ch06_lean          the fights on the stairs: whose round it is changes with the floor
//   ch06_adjuster      THE CLAIMS ADJUSTER: the first 30 of every hit is not covered
//   ch06_sludge_duel   KURT BREEZESTEIN: one chord, six rounds, and nothing changes the number on the bar

/** Tutorial and help toasts are onboarding: beige (docs/STORY_BIBLE.md, "Lucky and the fourth wall"). */
const TIP = { tip: true };
const MELTING = { portrait: 'phoenix_melting' };
const DEADPAN = { portrait: 'phoenix_deadpan' };
const RAGE = { portrait: 'lucky_rage' };

/** What the deductible opens at, what a round adds to it, and where it stops. */
export const DEDUCTIBLE = { start: 30, add: 5, cap: 60 };
/** What the bar reads at the end of each round. Nothing in the game changes these six numbers. */
export const GRAVITY = [12, 26, 42, 60, 80, 100];
/** The word, a letter a round. */
export const CHORD = ['D', 'O', 'O', 'O', 'O', 'M'];
/** Diego, while he is listening. */
export const REVERENT_LINES = [
  'Man. Listen to that LOW END.',
  "It's in my fillings, man.",
  "He's so sad, man. Can you hear that? That's not a mad chord.",
];

/** `ch06_lean`: every other round is thrown downhill by the band. */
function ch06_lean() {
  return {
    onStart(m) {
      if (m.flags.ch06_leanFight) return;
      m.flags.ch06_leanFight = true;
      m.toast('Downhill hits harder. The slip says whose round it is.', TIP);
    },
    onRound(m, n) {
      if (n > 1) m.emit({ type: 'sfx', name: 'lean_low' });
      m.setLean(n % 2 === 1 ? 'party' : 'enemy');
    },
  };
}

/**
 * `ch06_adjuster`: the size of a hit is everything. The deductible comes off the front of each one, and it goes up at
 * the end of every round. Every fourth round it announces ACT OF GOD, and BZZZZT takes that back.
 */
function ch06_adjuster() {
  const it = (m) => m.enemies().find((c) => c.id === 'claims_adjuster');
  return {
    onStart(m) {
      m.setDeductible(it(m), DEDUCTIBLE.start);
      m.toast('The first 30 of every hit is not covered. One big hit beats many small ones.', TIP);
    },
    onRound(m, n) {
      const phoenix = m.find('phoenix');
      if (n === 5 && phoenix && m.isAlive(phoenix)) m.say('phoenix', 'My brain thinks one big one.', DEADPAN);
    },
    onRoundEnd(m) {
      const t = it(m);
      if (t && m.isAlive(t) && t.deductible < DEDUCTIBLE.cap) m.setDeductible(t, Math.min(DEDUCTIBLE.cap, t.deductible + DEDUCTIBLE.add));
    },
    onCancel(m, t, { kind }) {
      if (kind) m.text('Not covered.');
    },
  };
}

/**
 * `ch06_sludge_duel`: every input works and nothing matters. Kurt plays one chord. Each round is a letter of it and a
 * number on the bar, whatever anybody did, and at 100 there is one line left in the window. The hits are real, they
 * are printed at full size, and `vars.ch06_dealt` keeps the total (the enemy's `unmoved` trait).
 */
function ch06_sludge_duel() {
  let letters = 0;
  let listened = 0;
  let wiped = false;
  const kurt = (m) => m.enemies().find((c) => c.id === 'kurt');
  /** A member's line, when they are up to say it. */
  const line = (m, who, text, opts = {}) => {
    const c = m.find(who);
    if (c && m.isAlive(c)) m.say(who, text, opts);
  };
  const letter = (m) => {
    const k = kurt(m);
    if (!k || letters >= CHORD.length) return;
    const i = letters;
    letters += 1;
    m.emit({ type: 'letter', i, letter: CHORD[i], gravity: GRAVITY[i] });
    m.changeBar(k, GRAVITY[i] - k.bar.value, { force: true, source: 'chord' });
  };
  return {
    onStart(m) {
      m.vars.ch06_dealt = 0;
      line(m, 'lucky', "That's not a health bar.");
      line(m, 'phoenix', "My brain thinks it's a weather report.", DEADPAN);
      line(m, 'lucky', "We'll hit it anyway.", RAGE);
      const diego = m.find('diego');
      if (diego && m.isAlive(diego)) m.pin(diego, 'REVERENT', 'He does not want to be cured.');
    },
    onRound(m, n) {
      if (n === 2) {
        const sticky = m.find('sticky');
        if (sticky && m.isAlive(sticky)) {
          m.say('narrator', 'The next snare hit is in fifteen minutes. Sticky is trying to wait.');
          m.pin(sticky, 'GRINDING', 'He is still trying to wait.');
        }
      }
      if (n === 4) {
        m.say('laserstein', 'Lovely. I have a dinner.');
        m.emit({ type: 'stage', fx: 'yacht', on: false });
        line(m, 'phoenix', 'My brain thinks he knows how it ends.', MELTING);
        const diego = m.find('diego');
        if (diego && m.unpin(diego, 'REVERENT')) line(m, 'diego', "Okay. I'm back. I'm sorry, man. Let's go.");
      }
    },
    onSkip(m, actor, why) {
      if (actor.id === 'kurt') { letter(m); return; }
      if (why === 'REVERENT') {
        m.say('diego', REVERENT_LINES[listened % REVERENT_LINES.length], { portrait: 'diego_peace' });
        listened += 1;
      }
    },
    onTurnStart(m, actor) {
      if (actor.id === 'kurt') letter(m);
    },
    onTalk(m, actor, t) {
      m.emit({ type: 'anim', who: t.uid, key: 'look' });
      m.text("He can't hear you. It's the volume.");
      m.flags.ch06_talkedKurt = true;
    },
    onWipe(m) {
      if (wiped) return;
      wiped = true;
      m.text('Nobody is up. The chord does not stop for it.');
    },
    onRoundEnd(m, n) {
      // Whatever happened to his turn, the letter comes out.
      while (letters < Math.min(n, CHORD.length)) letter(m);
      if (letters < CHORD.length) return;
      for (const c of m.party()) if (c.ko) m.revive(c, 1);
      m.setMeter(Math.max(75, m.meter), { source: 'chord' });
      m.setFinale({ who: 'lucky', id: 'one_more_chord', label: 'ONE MORE CHORD', move: { freq: 'HIGH', pow: 1000, noCrit: true } });
    },
    onFinale(m, actor, dealt) {
      m.vars.ch06_lastChord = dealt;
      m.finish('win');
    },
  };
}

export const CH06_SCRIPTS = { ch06_lean, ch06_adjuster, ch06_sludge_duel };
export default CH06_SCRIPTS;
