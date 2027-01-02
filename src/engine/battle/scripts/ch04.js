// Chapter 4's scripted battles (docs/chapters/CH04_DESIGN.md "Battles"), keyed by encounter `script`.
// Same shape as ch01.js to ch03.js: each entry is a factory returning a fresh hooks object. Pure module: no Phaser.
//
//   ch04_scooters      FERAL SCOOTERS: the pack rule, said once
//   ch04_checkers      WRISTBAND CHECKERS: armor, and a wristband that does not get items
//   ch04_hype          THE HYPE DRONE: it is loud, and its friends keep it standing
//   ch04_ad_blimp      THE AD BLIMP: optional. Aloft until something makes it sag. The banner is its next move
//   ch04_the_line      THE LINE: optional. Forty people and one mood. Beaten it pays; talked down it leaves a brisket
//   ch04_bring_it_back THE POOPOOPEEPEE MAN: no HP. IMMINENT fills, he scats, and the fight ends when somebody asks
//   ch04_great_big_thing GREAT BIG THING CRAWLING ALL OVER ME: he hits where four is. Do not be there
//   ch04_the_finger    THE JUDGES' TABLE: loud, not right
//   ch04_the_lot       THE LOT: optional. Every riff is free while the generator has fuel

import { makePit } from '../Pit.js';

/** Tutorial and help toasts are onboarding: beige (docs/STORY_BIBLE.md, "Lucky and the fourth wall"). */
const TIP = { tip: true };

/** `ch04_scooters`: both scooter fights on the Strip. The first one says the pack rule. */
function ch04_scooters() {
  return {
    onStart(m) {
      m.text('Feral Scooters. Nobody ended the ride.');
      if (m.flags.ch04_packTaught) return;
      m.flags.ch04_packTaught = true;
      m.toast('A scooter hits harder for every other scooter standing. Thin the pack.', TIP);
    },
  };
}

/** `ch04_checkers`: two Wristband Checkers in armor. The first Wrong Color says what it closed. */
function ch04_checkers() {
  let told = false;
  return {
    onStart(m) {
      m.text('Two Wristband Checkers. They have scanned the band already. From over there.');
    },
    onAction(m, actor, a) {
      if (told || actor.id !== 'wristband_checker' || a.skill !== 'wrong_color') return;
      told = true;
      m.toast('WRONG COLOR closes ITEM until the end of the next round.', TIP);
    },
  };
}

/** `ch04_hype`: a Hype Drone between two Brand Ambassadors. */
function ch04_hype() {
  return {
    onStart(m) {
      m.text('The Hype Drone would like to know if the band is ready. It asks again.');
    },
  };
}

/**
 * `ch04_ad_blimp`: one enemy, aloft. PHYS does not reach it until a NOISE hit or a crit makes it SAG (the model's
 * `traits.aloft`). Its banner changes every round, the banner is its next move, and the SETLIST shows it.
 */
export const BANNERS = ['now_leasing', 'drift', 'act_now', 'limited_time', 'drift', 'act_now'];
export const BANNER_LABEL = { now_leasing: 'NOW LEASING', limited_time: 'LIMITED TIME', act_now: 'ACT NOW', drift: 'YOUR AD HERE' };
/** The banner the blimp flies in round `n`. */
export function bannerFor(n) { return BANNERS[(Math.max(1, n) - 1) % BANNERS.length]; }

function ch04_ad_blimp() {
  let told = false;
  const blimp = (m) => m.enemies().find((c) => c.id === 'ad_blimp');
  return {
    onStart(m) {
      m.text('The Ad Blimp is up there on purpose.');
      m.toast('PHYS does not reach it. A NOISE hit or a crit on the crash brings it down for a round.', TIP);
    },
    onRound(m, n) {
      const b = blimp(m);
      if (!b || !m.isAlive(b)) return;
      const id = bannerFor(n);
      b.ai = [{ do: id, weight: 1 }];
      m.setSetlistNote({ text: `BANNER: ${BANNER_LABEL[id]}` });
      if (n > 1) m.text(`The banner changes. ${BANNER_LABEL[id]}.`);
    },
    onAction(m, actor, a) {
      if (told || actor.side !== 'party' || (m.actionStats.misses || 0) === 0 || !['strum', 'riff'].includes(a.cmd)) return;
      const b = blimp(m);
      if (!b || !m.isAlive(b) || b.status.some((s) => s.id === 'SAGGING')) return;
      told = true;
      const phoenix = m.find('phoenix');
      if (phoenix && m.isAlive(phoenix)) m.say('phoenix', 'My brain thinks it is higher than that.', { portrait: 'phoenix_deadpan' });
    },
    onSkip(m, actor) {
      if (actor.id === 'ad_blimp') m.setSetlistNote({ text: `BANNER: ${BANNER_LABEL[bannerFor(m.round)]}`, struck: true });
    },
  };
}

/** `ch04_the_line`: fought, it pays its $14. Talked down, it pays nothing and somebody leaves a Quantum Brisket. */
function ch04_the_line() {
  return {
    onStart(m) {
      m.text('The Line. It has been here since the first blimp. It does not know what for.');
      if (m.hasTalk(m.find('diego'))) m.toast('The Line can be fought. It can also be talked to.', TIP);
    },
    onLeave(m, uid, how) {
      if (how !== 'walk' || !String(uid).startsWith('the_line')) return;
      m.bonusDrops.push('quantum_brisket');
      m.text('Somebody left a brisket to hold the spot.');
    },
  };
}

/**
 * `ch04_bring_it_back`: THE POOPOOPEEPEE MAN. He has no HP. IMMINENT starts at 30 and every announcement adds 25. A
 * hit interrupts him: 3 off the bar, 6 on a late crit, 6 a round at most, which slows him by a round. At 100 nothing
 * interrupts him: his next turn is the breath, and
 * then he scats: a volley on the swing grid, which as far as he is concerned is the thing he promised. The bar falls
 * to 40 and it starts again, longer each time. Diego's TALK ends it: "Which greats?", and then the list, for as long
 * as the player keeps asking. Every question answers something he just said: TALK is shut until the first chorus,
 * when he says the word. After the third chorus Diego asks on his own. The fight always ends on the list.
 */
export const PPP = { announce: 25, hit: 3, crit: 6, cap: 6, after: 40, crowd: 60, crowdFall: 8, bank: 30, bankPerName: 2, inches: 6 };
export const ANNOUNCEMENTS = [
  'Front row. You know what\'s coming.',
  'Rows two and three. You are not safe either.',
  'It is going to happen. It is going to happen to all of you.',
  'It is IMMINENT.',
];
/** The list, as the bible has it. Names he says: none appears, none gets a line, none gets a picture. */
export const THE_LIST = ['Ella Fitzgerald.', 'Louis Armstrong.', 'Cab Calloway.', 'John Lennon.', 'Scatman Crothers.', 'Scatman John.', 'Dave Matthews.', 'GG Allin.'];
/** What each name strikes off the SETLIST: the turn he will not get to. */
const STRUCK = ['FRONT ROW', 'ROWS TWO AND THREE', 'ALL OF YOU', 'IMMINENT', 'THE BREATH', 'THE CHORUS', 'THE OTHER CHORUS', 'THE ENCORE'];
const ROOM = [
  'A poncho opens in the front row.',
  'Then an umbrella.',
  'The Tall Guitarist moves his chair back.',
  'The session players take a step toward the wings. Earl does not move.',
];
/**
 * What Diego asks about: `scat` is said after the first chorus, `all` on every turn he has after that until somebody
 * asks, and `greats` behind his answer. So the line before a question is always the line it is about.
 */
export const PPP_SETUP = {
  scat: 'That was scat. I told you I was bringing poopoo and peepee back.',
  all: 'Poopoo. Peepee. Scat. I am bringing all of it back.',
  greats: 'All the rock and roll greats were into scat.',
};
const NO_TALK = { who: 'diego', cmd: 'talk', reason: 'Nothing to ask yet, man.' };

function ch04_bring_it_back() {
  let done = false;
  let cut = 0; // what hits have taken off the bar this round
  let said = 0; // announcements since the last chorus
  let choruses = 0;
  let depth = 0; // names heard
  let crowd = PPP.crowd;
  let inched = 0;
  let hitTold = false;
  let capTold = false;
  let fullTold = false;
  let cleanTold = false;
  let breathTold = false;
  const man = (m) => m.enemies().find((c) => c.id === 'ppp_man');
  const setBar = (m, t, v) => m.changeBar(t, v - t.bar.value, { force: true, source: 'script' });
  // The pit is the band's side of the room: what it pays and what a heckler costs moves CROWD, and goes in the bank.
  const pit = makePit({ add: (m, n) => { crowd = Math.max(0, Math.min(100, crowd + n)); m.setStageBar('right', { value: crowd }); } });

  const end = (m) => {
    if (done) return;
    done = true;
    m.vars.ch04_listDepth = depth;
    const bank = Math.max(0, PPP.bank + PPP.bankPerName * depth + pit.bank(m));
    m.vars.crowdBank = (m.vars.crowdBank || 0) + bank;
    m.setStageBar('right', { value: crowd + bank });
    m.setSetlistNote(null);
    m.emit({ type: 'sfx', name: 'zap' });
    m.text('The judges\' buzzer.');
    m.emit({ type: 'anim', who: 'ppp_man', key: 'bow' });
    m.text('He bows.');
    m.emit({ type: 'music', id: null, cut: true });
    m.finish('win');
  };

  /** One more name, said with the same reverence as the first. Each strikes his next turn off the SETLIST. */
  const name = (m, d) => {
    m.setSetlistNote({ text: `NEXT: ${STRUCK[d - 1]}`, struck: true });
    if (d === 1) return;
    m.say('ppp', THE_LIST[d - 1]);
    if (d === 4) {
      m.say('diego', "Okay. That one's rock and roll, man.");
      m.say('ppp', "They all are. 'Come Together.'");
    } else if (d === 5) {
      m.emit({ type: 'anim', who: 'earl_man', key: 'floor' });
    } else if (d === 6) {
      m.say('phoenix', "My brain thinks he's just reading names with the word in them now.", { portrait: 'phoenix_deadpan' });
    } else if (d === 7) {
      m.say('diego', 'That was a bus, man.');
    } else if (d === 8) {
      m.say('diego', "That one's not a jazz singer, man.");
      m.say('ppp', 'Same thing.');
      m.say('earl', "Yep, that's the list.");
    }
  };

  const ask = (m) => {
    m.prompt(['Keep asking', "That's enough"], (i) => {
      if (done) return;
      if (i === 1) { end(m); return; }
      depth += 1;
      name(m, depth);
      if (depth >= THE_LIST.length) end(m); else ask(m);
    }, { auto: 1 });
  };

  /** The joke, all in one turn: nothing gets between a line and the reply to it. `own`: nobody asked, so Diego does. */
  const joke = (m, own = false) => {
    const t = man(m);
    if (done || !t) return;
    if (own) {
      m.say('ppp', PPP_SETUP.all);
      m.text('Diego cannot not ask.');
      m.say('diego', 'How are those connected?');
    }
    m.say('ppp', "I don't know what one has to do with the other. I do both.");
    m.say('ppp', PPP_SETUP.greats);
    m.say('diego', 'Which greats, man? Like, of days gone by. Who was into scat?');
    m.say('ppp', THE_LIST[0]);
    m.wait(1400);
    m.say('diego', "That's a jazz singer, man.");
    m.say('ppp', 'One of the greats.');
    m.say('phoenix', "My brain thinks he's technically correct and I hate it.", { portrait: 'phoenix_deadpan' });
    // He is so pleased somebody asked that he loses his place in the form.
    setBar(m, t, 0);
    depth = 1;
    name(m, 1);
    ask(m);
  };

  return {
    onStart(m) {
      m.setStageBar('right', { label: 'CROWD', value: crowd, max: 100, color: 'white', at: 'top' });
      m.pit = pit;
      m.locks.push(NO_TALK);
      m.text('He has a band. The band has charts. Earl has the root.');
    },
    onRound(m, n) {
      if (done) return;
      cut = 0;
      if (n === 1) m.toast('He swings. The crash is late in here. Hit on the back of the beat.', TIP);
      pit.round(m, n);
    },
    onTurnStart(m, actor) {
      if (done) return;
      // Earl and the session players are fixtures. They never act.
      if (actor.side === 'enemy' && actor.id !== 'ppp_man') { actor.acted = true; return; }
      if (actor.id !== 'ppp_man') return;
      if (actor.bar.value >= actor.bar.max) {
        // The breath. The song drops out, the screen holds for a bar, and then the AI throws the chorus.
        m.emit({ type: 'anim', who: actor.uid, key: 'breath' });
        m.text('He takes the biggest breath in the game.');
        m.emit({ type: 'stage', fx: 'breath', ms: 2000 });
        m.text('The front row is entirely poncho.');
        if (!breathTold) { breathTold = true; m.toast("Dodge on the back of the beat. Earl's bass is where it is.", TIP); }
        actor.ai = [{ do: `chorus_${Math.min(3, choruses + 1)}`, target: 'random', weight: 1 }];
        return;
      }
      // An announcement. Detail-free, and in order.
      actor.acted = true;
      m.emit({ type: 'anim', who: actor.uid, key: 'announce' });
      m.say('ppp', choruses ? PPP_SETUP.all : ANNOUNCEMENTS[Math.min(said, ANNOUNCEMENTS.length - 1)]);
      said += 1;
      m.changeBar(actor, PPP.announce, { source: 'announce' });
    },
    onSkip(m, actor) {
      if (done || actor.id !== 'ppp_man') return;
      m.text('He has lost his place. IMMINENT does not move.');
    },
    onBarHit(m, t, hit) {
      if (done || t.id !== 'ppp_man') return;
      // At 100 it is coming. Nothing takes it back.
      if (t.bar.value >= t.bar.max) {
        if (!fullTold) { fullTold = true; m.text('It is IMMINENT. Nothing interrupts that.'); }
        return;
      }
      const left = PPP.cap - cut;
      if (left <= 0) {
        if (!capTold) { capTold = true; m.text('He cannot be stopped. He can be slowed.'); }
        return;
      }
      const n = Math.min(left, hit.crit ? PPP.crit : PPP.hit);
      cut += n;
      if (!hitTold) { hitTold = true; m.text('It does not hurt him. It interrupts him.'); }
      m.changeBar(t, -n, { by: hit.by, source: 'hit' });
    },
    onAction(m, actor, a) {
      if (done || actor.side !== 'party') return;
      pit.action(m, actor, a);
      if (a.clean && !cleanTold) { cleanTold = true; m.toast('Too clean. Later.', TIP); }
    },
    onTalk(m, actor, t, res) {
      if (done || t.id !== 'ppp_man') return;
      if (res.handle === 'connected') joke(m);
    },
    onVolley(m, actor) {
      if (done || actor.id !== 'ppp_man') return;
      choruses += 1;
      said = 0;
      actor.ai = [];
      if (!m.living('party').length) return; // the band is down: the loss is the model's
      m.text('That was it. That was the whole thing.');
      setBar(m, actor, PPP.after);
      if (choruses === 1) {
        // The word is out. Now there is something to ask about.
        m.say('ppp', PPP_SETUP.scat);
        m.locks = m.locks.filter((l) => l !== NO_TALK);
        if (m.hasTalk(m.find('diego'))) m.toast('Diego has a question. TALK.', TIP);
      }
      if (choruses >= 3) joke(m, true);
    },
    onRoundEnd(m, n) {
      if (done) return;
      // The room reacts, once a round. Earl does not move.
      crowd = Math.max(0, crowd - PPP.crowdFall);
      m.setStageBar('right', { value: crowd });
      m.text(ROOM[Math.min(n, ROOM.length) - 1]);
      m.emit({ type: 'stage', fx: 'chairBack', uid: 'tall_man', id: 'tall_man' });
      if (inched < PPP.inches) {
        inched += 1;
        m.emit({ type: 'stage', fx: 'inch', uid: 'session_guitar', dx: -4 });
        m.emit({ type: 'stage', fx: 'inch', uid: 'session_drums', dx: 4 });
      }
      pit.roundEnd(m, n);
    },
  };
}

/**
 * `ch04_great_big_thing`: phase 1 of the final. Alibi's schedule is on the SETLIST, four ahead, and he hits where four
 * is. He cannot fall: at 35% of his HP, or at the end of round 9, his next turn is THE LYRIC, and the fight ends on it
 * (a win, with no sting: CS4-14 is what follows). Salamander does not have to be down. Greg holds the root.
 */
export const GBT = { lyricPct: 35, lyricRound: 9, recalcPct: 67, calibrateMax: 3, calibrateDef: 1.1 };

function ch04_great_big_thing() {
  let lyric = false;
  let done = false;
  let calibrations = 0;
  let missesSeen = 0;
  let niceSaid = false;
  let wrongTold = false;
  const queueLyric = (m) => {
    if (lyric) return;
    lyric = true;
    m.setSetlistNote({ text: 'ALIBI: THE LYRIC' });
  };
  return {
    hpBelow: [{ who: 'alibi_boss', pct: GBT.recalcPct }, { who: 'alibi_boss', pct: GBT.lyricPct }],
    onStart(m) {
      const alibi = m.find('alibi_boss');
      if (alibi) alibi.minHp = 1;
      m.text('Great Big Thing Crawling All Over Me. Stage A. Perfectly in time.');
      m.toast("His hits land on four. Sticky's accents are not on four. Dodge on an accent.", TIP);
    },
    onRound(m, n) {
      if (n === 2) {
        m.say('alibi', 'Your drummer is thirteen errors per bar.');
        m.say('sticky', 'CLANK.');
      }
    },
    onHpBelow(m, uid, pct) {
      if (pct === GBT.recalcPct) m.say('alibi', 'Recalculating.');
      if (pct === GBT.lyricPct) queueLyric(m);
    },
    onRoundEnd(m, n) {
      if (n >= GBT.lyricRound) queueLyric(m);
    },
    onTurnStart(m, actor) {
      if (done || !lyric || actor.id !== 'alibi_boss') return;
      done = true;
      m.emit({ type: 'anim', who: actor.uid, key: 'mic' });
      m.text('Alibi steps to the microphone. He has calculated what this room needs.');
      m.finish('win');
    },
    onAction(m, actor, a) {
      if (actor.side !== 'enemy') return;
      // CALIBRATE: his DEF rises a tenth for the fight, three times at most.
      if (actor.id === 'alibi_boss' && a.skill === 'calibrate' && calibrations < GBT.calibrateMax) {
        calibrations += 1;
        actor.def = Math.round(actor.def * GBT.calibrateDef);
      }
      const misses = m.actionStats.misses || 0;
      if (!niceSaid && misses > missesSeen) { niceSaid = true; m.say('greg', 'Oh, nice.', { small: true }); }
      missesSeen = misses;
      if (!wrongTold && (m.actionStats.wrongPress || 0) > 0) { wrongTold = true; m.toast("That was his beat. Press on Sticky's.", TIP); }
    },
  };
}

/**
 * `ch04_the_finger`: phase 2. The Tall Guitarist has no HP. THE FINGER is the bar on the table, 0 to 100, and the cycle
 * judge decides what each loud action is worth: `on` fills it by how loud it was, `clean` drains it, `off` is nothing.
 * TUNE drains it a little and the end of every round a little more. On rounds 3, 7 and 11 he reaches for the button.
 */
export const FINGER = {
  fill: { strum: 3, riff: 4, noise: 5, sync: 7 }, gridAccent: 2.5, toonMult: [1, 1, 1.25, 1.5], outOfTune: 2,
  clean: 4, tune: 4, drift: 2, driftEasy: 1, whisper: 5, button: 10, buttonEasy: 5, holdBack: 8,
  reachRounds: [3, 7, 11], lastRound: 14, mercyRound: 5, mercyUnder: 25, lines: [35, 70],
  bank: 40, bankPerUnlit: 5, bankNoClean: 5,
};

function ch04_the_finger() {
  let finger = 0;
  let done = false;
  let gagSaid = false;
  let cleanEver = false;
  let atReach = null;
  let messSaid = false;
  const said = new Set();
  const loud = {};
  const set = (m, v) => {
    finger = Math.max(0, Math.min(100, Math.round(v)));
    m.setStageBar('right', { value: finger });
    for (const at of FINGER.lines) {
      if (finger < at || said.has(at)) continue;
      said.add(at);
      if (at === 35) m.say('narrator', 'One finger. Against the glass. Nearly in time.');
      if (at === 70) { m.text('The crowd starts to nod. Out of phase with each other.'); m.say('tall_guitarist', "It's a mess."); }
    }
    if (finger >= 100 && !done) {
      done = true;
      const tg = m.find('tall_guitarist');
      if (tg) m.emit({ type: 'anim', who: tg.uid, key: 'tap' });
      m.emit({ type: 'sfx', name: 'glass_tap' });
      m.text('One impeccably manicured finger on the crystal. On the accents. For a full bar.');
      const unlit = 3 - (m.strikes || 0);
      m.vars.crowdBank = (m.vars.crowdBank || 0) + FINGER.bank + FINGER.bankPerUnlit * unlit + (cleanEver ? 0 : FINGER.bankNoClean);
      m.finish('win');
    }
  };
  const lose = (m) => {
    if (done) return;
    done = true;
    m.say('tall_guitarist', 'Thank you. Next.');
    m.finish('lose');
  };
  return {
    onStart(m) {
      m.setStageBar('right', { label: 'FINGER', value: 0, max: 100, color: 'white' });
      m.text("The judges' table. One chair matters.");
      m.toast('Loud, not right. Land on the lurch and the finger moves.', TIP);
    },
    onRound(m, n) {
      const tg = m.find('tall_guitarist');
      if (tg && m.isAlive(tg)) {
        tg.ai = FINGER.reachRounds.includes(n) ? [{ do: 'reach_out', target: 'self', weight: 1 }]
          : [{ do: 'sip', target: 'self', weight: 2 }, { do: 'watch', target: 'random', weight: 1 }];
      }
      const sponsor = m.find('sponsor');
      if (sponsor && m.isAlive(sponsor)) sponsor.ai = [{ do: n % 2 === 0 ? 'whisper' : 'cufflinks', target: 'self', weight: 1 }];
      if (n === FINGER.mercyRound + 1 && finger < FINGER.mercyUnder && !m.gridMercy) {
        m.gridMercy = true;
        m.say('greg', "It's the lurch, man. Lean on the lurch.", { small: true });
      }
    },
    onCycle(m, actor, a, res) {
      if (done) return;
      if (res.cycle === 'clean') { cleanEver = true; m.text('Clean. He has heard clean.'); set(m, finger - FINGER.clean); return; }
      let add = 0;
      if (res.cycle === 'grid') add = FINGER.gridAccent * (res.accents || 0);
      else if (res.cycle === 'on') add = FINGER.fill[a.cmd] || 0;
      if (!add) return;
      add *= FINGER.toonMult[Math.min(3, m.toonLevel)] || 1;
      if ((actor.status || []).some((st) => st.id === 'OUT_OF_TUNE')) {
        add += FINGER.outOfTune;
        if (!messSaid) { messSaid = true; m.text("It's a mess."); }
      }
      loud[actor.uid] = (loud[actor.uid] || 0) + add;
      set(m, finger + add);
    },
    onAction(m, actor, a) {
      if (done) return;
      if (actor.side === 'party' && a.cmd === 'tune') set(m, finger - FINGER.tune);
      if (actor.id === 'sponsor' && a.skill === 'whisper') set(m, finger - FINGER.whisper);
      if (actor.id === 'tall_guitarist' && a.skill === 'button') {
        m.emit({ type: 'word', word: 'bzzzzt', who: actor.uid, level: 2, scripted: true });
        m.setStrikes((m.strikes || 0) + 1);
        const pool = m.living('party');
        const top = pool.reduce((b, c) => ((loud[c.uid] || 0) > (loud[b.uid] || 0) ? c : b), pool[0]);
        if (top) m.inflict(top, 'UNPLUGGED', 1);
        set(m, finger - (m.difficulty === 'easy' ? FINGER.buttonEasy : FINGER.button));
        if ((m.strikes || 0) >= 3) lose(m);
      }
    },
    onReach(m, actor) {
      if (actor.id === 'tall_guitarist') atReach = finger;
    },
    onTurnStart(m, actor) {
      // If the finger rose enough between the reach and his turn, his hand goes back to the glass.
      if (actor.id === 'tall_guitarist' && actor.reach && atReach !== null && finger - atReach >= FINGER.holdBack) {
        m.withdrawReach(actor, 'His hand goes back to the glass.');
        atReach = null;
      }
    },
    onCancel(m, t, { kind }) {
      if (t.id !== 'tall_guitarist' || kind !== 'reach') return;
      atReach = null;
      m.text('Lucky buzzes the buzzer.');
      m.say('tall_guitarist', '...Huh.');
    },
    onBarHit(m, target) {
      if (gagSaid || target.id !== 'tall_guitarist') return;
      gagSaid = true;
      m.say('lucky', "Where's your health bar?");
      m.say('tall_guitarist', "I don't have health. I have taste.");
    },
    onLeave(m, uid, how) {
      if (String(uid).startsWith('sponsor') && how === 'walk') m.flags.ch04_sponsorTalked = true;
    },
    onRoundEnd(m, n) {
      if (done) return;
      m.text('His attention drifts to the glass.');
      set(m, finger - (m.difficulty === 'easy' ? FINGER.driftEasy : FINGER.drift));
      if (!done && n >= FINGER.lastRound) lose(m);
    },
  };
}

/** THE LOT's fuel: rounds of music the generator has left, and with a gas can, three more. */
export const LOT_FUEL = { base: 8, gas: 3 };

/** `ch04_the_lot`: the flatbed. FUEL falls one a round; at zero the generator stops and the set ends where it ends. */
function ch04_the_lot() {
  let fuel = LOT_FUEL.base;
  return {
    onStart(m) {
      fuel = LOT_FUEL.base + (m.flags.ch04_lotGassed ? LOT_FUEL.gas : 0);
      m.flags.ch04_lotDry = false;
      m.setStageBar('right', { label: 'FUEL', value: fuel, max: LOT_FUEL.base + LOT_FUEL.gas, color: 'orange' });
      m.text('Lot C. A flatbed and a sky, again.');
      m.toast('Every riff is free while there is fuel. Nobody is selling anything.', TIP);
    },
    onWipe(m) {
      // Nobody loses on the flatbed: the band stops, and so does the set.
      if (m.ended) return;
      m.flags.ch04_lotDry = true;
      m.text('The set ends where it ends.');
      m.finish('win');
    },
    onRoundEnd(m) {
      if (m.ended) return;
      fuel -= 1;
      m.setStageBar('right', { value: fuel });
      if (fuel > 0) return;
      m.flags.ch04_lotDry = true;
      m.text('The generator stops.');
      m.finish('win');
    },
  };
}

export const CH04_SCRIPTS = {
  ch04_scooters,
  ch04_checkers,
  ch04_hype,
  ch04_ad_blimp,
  ch04_the_line,
  ch04_bring_it_back,
  ch04_great_big_thing,
  ch04_the_finger,
  ch04_the_lot,
};

export default CH04_SCRIPTS;
