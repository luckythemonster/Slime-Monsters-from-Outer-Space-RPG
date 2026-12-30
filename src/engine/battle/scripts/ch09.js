// Chapter 9's scripted battles (docs/chapters/CH09_DESIGN.md "Battles"), keyed by encounter `script`.
// Same shape as ch01.js to ch08.js: each entry is a factory returning a fresh hooks object. Pure module: no Phaser.
//
//   ch09_ribbon            THE RIBBON CUTTING: a crowd that starts sitting down, and a check that ends it when it tears
//   ch09_turnstiles        floor 37: Diego behind the amp for the last time (`ch09_open_plan` is the same)
//   ch09_dad               DAD: he only talks. Balloons, beige, ARGUE, the clipping, the migraine
//   ch09_four_headliners   THE THIRD BASEMENT: a set with four of her in it, a string a round. QUIET, then LOUD

import { makePit } from '../Pit.js';
import { favoriteRiff } from '../../Stats.js';
import { hasStatus } from '../statuses.js';
import { BALLOON } from '../Balloon.js';

/** Tutorial and help toasts are onboarding: beige (docs/STORY_BIBLE.md, "Lucky and the fourth wall"). */
const TIP = { tip: true };

/**
 * The numbers of the set. `served`: how much of itself a beaten Noise Complaint comes back with. `sunny`: the CROWD her
 * string is worth. `scream` and `loud`: what lands on everybody across the stage. `told`: what THE PORCH starts at when
 * the neighbors were told the truth. `fall`: the CROWD a round costs. `bank`: the CROWD the night is worth on top.
 */
export const HEADLINERS = { crowd: 40, sunny: 25, fall: 5, scream: 95, loud: 260, served: 0.6, told: 0.75, quiet: 5, bank: 20 };

/** Who plays what, in order. The set goes round again after LOUD. */
export const STRINGS = [
  { mood: 'cool', string: 'E', stem: 'bass_e', line: 'No.', tip: 'E: one of them does not get its turn.' },
  { mood: 'sunny', string: 'A', stem: 'bass_a', line: 'Everybody!', tip: 'A: the CROWD goes up.' },
  { mood: 'business', string: 'D', stem: 'bass_d', line: "That's covered.", tip: 'D: the next riff gets its AMP back.' },
  { mood: 'scream', string: 'G', stem: 'bass_g', line: 'You are all being so GOOD.', tip: 'G: one hit on everybody.' },
];
const STEMS = STRINGS.map((s) => s.stem);

/** Which of her plays in round n, or `quiet` or `loud`. */
export function stringOf(n) {
  if (n === HEADLINERS.quiet) return 'quiet';
  if (n === HEADLINERS.quiet + 1) return 'loud';
  return STRINGS[(n < HEADLINERS.quiet ? n - 1 : n - HEADLINERS.quiet - 2) % STRINGS.length];
}
const nextNote = (n) => {
  const s = stringOf(n);
  return { text: s === 'quiet' ? 'NEXT: QUIET' : s === 'loud' ? 'NEXT: LOUD' : `NEXT: ${s.string}, ${s.mood.toUpperCase()}` };
};

function ch09_four_headliners() {
  let crowd = HEADLINERS.crowd;
  let refuse = false; // COOL's string: the first of them to take a turn this round does not
  let refund = false; // BUSINESS's: the first riff of the round is covered
  let amp = 0;
  let banked = false;
  const porch = (m) => m.enemies().find((c) => c.id === 'the_porch');
  const move = (m, n) => { crowd = Math.max(0, Math.min(100, crowd + n)); m.setStageBar('right', { value: crowd }); };
  const pit = makePit({ add: move });
  const she = (m, mood, text) => m.say(`kool_${mood}`, text);
  const mix = (m, mute) => m.emit({ type: 'music', mute });
  const everybody = (m, amount) => { for (const e of m.living('enemy')) m.damage(e, amount, { source: 'script', by: 'lucky', freq: 'LOW', scripted: true }); };
  const wings = (m, mood, on) => {
    m.emit({ type: 'stage', fx: 'unwatch', id: `kool_${mood}` });
    m.emit({ type: 'stage', fx: 'watcher', id: `kool_${mood}`, sprite: on ? 'kool_pixie' : `kool_${mood}`, ...SPOTS[mood], ...(on ? { y: SPOTS[mood].y - 14 } : {}) });
  };

  const play = (m, s, n) => {
    she(m, s.mood, s.line);
    if (n <= STRINGS.length) m.toast(s.tip, TIP);
    m.emit({ type: 'stage', fx: 'pluck', id: `kool_${s.mood}` });
    if (s.mood === 'cool') refuse = true;
    else if (s.mood === 'sunny') { move(m, HEADLINERS.sunny); m.text('The room sings the part. It is one note.'); }
    else if (s.mood === 'business') refund = true;
    else { m.emit({ type: 'shake', px: 2, ms: 300 }); everybody(m, HEADLINERS.scream); }
  };
  const quiet = (m) => {
    m.nobodyHurt = true;
    m.quiet = true;
    mix(m, [...STEMS.slice(1), 'drums', 'lead']);
    wings(m, 'sunny', true);
    wings(m, 'scream', true);
    m.text('two of her are very small, and have wings.');
    m.text('nobody on either side hurts anybody.');
    m.emit({ type: 'stage', fx: 'dust' });
    if (!m.flags.ch09_quietTip) { m.flags.ch09_quietTip = true; m.toast('QUIET. Heal up. TUNE. The next one is LOUD.', TIP); }
  };
  const loud = (m) => {
    m.nobodyHurt = false;
    m.quiet = false;
    mix(m, []);
    wings(m, 'scream', false);
    she(m, 'scream', 'and THANK YOU for having us.');
    m.emit({ type: 'stage', fx: 'shockwave' });
    // Nobody is served again, and nothing is holding the porch up.
    const p = porch(m);
    if (p) p.minHp = 0;
    everybody(m, HEADLINERS.loud);
    move(m, HEADLINERS.sunny);
    m.text('SUNNY is still a pixie. She has not noticed.');
    she(m, 'business', 'She does that.');
  };

  return {
    onStart(m) {
      m.pit = pit;
      m.setStageBar('right', { label: 'CROWD', value: crowd, max: 100, color: 'white', at: 'top' });
      const p = porch(m);
      p.minHp = 1;
      if (m.flags.ch09_porchTold) p.hp = Math.floor(p.maxHp * HEADLINERS.told);
      m.text('A man in a robe is standing at the front of it. He used to live downstairs.');
      m.say('the_porch', 'I moved four times.');
    },
    onRound(m, n) {
      refuse = false;
      refund = false;
      const s = stringOf(n);
      if (s === 'quiet') quiet(m);
      else if (s === 'loud') loud(m);
      else {
        for (const e of m.enemies()) {
          if (n > HEADLINERS.quiet || e.id !== 'noise_complaint' || !e.ko) continue;
          m.revive(e, Math.round(e.maxHp * HEADLINERS.served));
          m.text('It has been served again.');
        }
        play(m, s, n);
      }
      if (m.ended) return;
      m.setSetlistNote(nextNote(n + 1));
      if (s !== 'quiet') pit.round(m, n);
    },
    onTurnStart(m, actor) {
      if (actor.side === 'party') { amp = actor.amp; return; }
      if (!refuse) return;
      refuse = false;
      actor.acted = true;
      m.text(`${actor.name} was about to. It thinks better of it.`);
    },
    onAction(m, actor, a) {
      if (actor.side !== 'party') return;
      if (refund && a && a.cmd === 'riff' && actor.amp < amp) {
        refund = false;
        m.changeAmp(actor, amp - actor.amp);
        m.text(`BUSINESS covers it. ${actor.name} has the AMP back.`);
      }
      pit.action(m, actor, a);
    },
    onDefeat(m, uid) {
      if (banked || m.living('enemy').some((e) => e.uid !== uid) || m.find(uid).side !== 'enemy') return;
      banked = true;
      m.setSetlistNote(null);
      m.vars.crowdBank = (m.vars.crowdBank || 0) + Math.max(0, HEADLINERS.bank + Math.round(crowd / 4) + pit.bank(m));
      m.text('Four of her stop on the same beat. It is the only thing they have ever agreed on.');
    },
    onRoundEnd(m, n) {
      if (n !== HEADLINERS.quiet) pit.roundEnd(m, n);
      if (!m.ended) move(m, -HEADLINERS.fall);
    },
  };
}

/** Where she stands, at the back of the stage. The encounter's `watchers` puts her there (src/data/encounters.json). */
export const SPOTS = { cool: { x: 24, y: 96 }, sunny: { x: 88, y: 96 }, business: { x: 168, y: 96 }, scream: { x: 232, y: 96 } };

/** A press on the beat, whatever kind it was: a timed riff, SLOW BEAT, a good dodge, or each accent of a bar of thirteen. */
export function beatsIn(a) {
  if (!a) return 0;
  if (Array.isArray(a.taps)) return a.taps.slice(1).filter((t) => t && t !== '0').length; // the first always lands
  return a.timing === 'on' || a.slow === 'on' || a.count === 'on' ? 1 : 0;
}

/** The ribbon cutting: `seats` shareholders, and what stands one up. `paid`: the request the pit shouts, in people. */
export const RIBBON = { seats: 40, hit: 2, beat: 3, toon: 4, bank: 10 };

function ch09_ribbon() {
  let up = 0;
  let first = true;
  let torn = false;
  const stand = (m, n) => {
    const was = up;
    up = Math.max(0, Math.min(RIBBON.seats, up + n));
    m.setStageBar('right', { value: up });
    if (up <= was || !first) return;
    first = false;
    m.text('One of them stands up. He is not sure why.');
  };
  const pit = makePit({ add: stand });
  return {
    onStart(m) {
      m.pit = pit;
      m.setStageBar('right', { label: 'STANDING', value: 0, max: RIBBON.seats, color: 'white', at: 'top' });
      m.text('Forty people in folding chairs. They own shares.');
      m.toast('Tear the Big Check and it is over. It hates NOISE.', TIP);
    },
    onRound(m, n) { pit.round(m, n); },
    onAction(m, actor, a) {
      if (actor.side !== 'party') return;
      const beats = beatsIn(a);
      if (beats) stand(m, RIBBON.beat * beats);
      else if (m.actionStats.hits > 0) stand(m, RIBBON.hit);
      pit.action(m, actor, a);
    },
    onToon(m) { stand(m, RIBBON.toon); },
    onDefeat(m, uid) {
      const c = m.find(uid);
      if (torn || !c || c.side !== 'enemy') return;
      const left = m.living('enemy').filter((e) => e !== c);
      if (c.id !== 'big_check' && left.length) return;
      torn = true;
      m.vars.crowdBank = (m.vars.crowdBank || 0) + RIBBON.bank + up + pit.bank(m);
      m.vars.ch09_stood = up;
      if (c.id !== 'big_check') return;
      m.text('The check tears down the middle. It takes a long time. Everybody watches.');
      for (const e of left) m.leave(e, 'leave');
    },
    onRoundEnd(m, n) { pit.roundEnd(m, n); },
  };
}

/** Vanguard law, for the last two fights: Diego is behind the amp until somebody lands one on the beat, or round 3. */
const NO_VISA = {
  turnstiles: { in: "No visa, man. It's a turnstile.", out: 'Okay. It only goes one way anyway.' },
  open_plan: { in: "I can't be in an open plan, man. They can see me.", out: 'Okay. Okay. Everybody can see everybody.' },
};
const noVisa = (lines) => () => {
  let hid = false;
  const out = (m) => { if (!hid) return; hid = false; if (m.rally('diego')) m.say('diego', lines.out); };
  return {
    onStart(m) {
      const diego = m.find('diego');
      if (!diego || !m.isAlive(diego) || m.hasNode(diego, 'stamped')) return;
      hid = true;
      m.say('diego', lines.in, { portrait: 'diego_panic' });
      m.inflict(diego, 'HIDING');
    },
    onAction(m, actor, a) { if (actor.side === 'party' && beatsIn(a)) out(m); },
    onRound(m, n) { if (n === 3) out(m); },
  };
};

// ---- DAD ------------------------------------------------------------------------------------------------------------

/**
 * The numbers. `talk`: balloons a round, above and below half. `pow`: a balloon that lands. `slap`: the Punk for one that
 * does not. `dull`: what each step of beige takes off Lucky. `agree`: the step that takes a turn, and where it leaves
 * them. `heal`: what ARGUE gives him. `clip`: the share of HP the clipping comes under. `rage`: the round after it.
 */
export const DAD = { talk: [2, 3], pow: 120, slap: 4, dull: 0.1, agree: [4, 2], support: 2, heal: 0.1, clip: 0.4, rage: 1.25, cowardGrow: 2 };

/** ARGUE: the comeback on the row, and what it gets. */
export const COMEBACKS = [
  ["I don't work here.", "Nobody works here, Lucky. We're a family."],
  ["You weren't at a single show.", 'I have the minutes.'],
  ["I'm not a demographic.", "That's a very strong demographic."],
  ['They remember us in Duluth.', 'Duluth is under review.'],
  ['Stop talking.', 'Noted.'],
];

const money = (n) => Math.round(n).toLocaleString('en-US');

/**
 * What he reads out of the save, in order. Each is `{ text, who? }`; one that does not apply is left out.
 * @param {{stats?: object, breakups?: number}} vars the save's
 * @param {object} riffs riffs.json, for the favorite's name
 */
export function dadLines(vars = {}, riffs = {}) {
  const s = vars.stats;
  const used = s ? Object.values(s.riffs || {}).reduce((n, k) => n + k, 0) : 0;
  const out = [{ id: 'work', who: 'lucky', text: 'WORK IS LOVE.' }];
  if (!s || !(used || s.earned || s.shows || s.cuesHit || s.cuesMissed)) out.push({ id: 'none', text: 'Your records are incomplete. Typical.' });
  else {
    const b = Number(vars.breakups) || 0;
    out.push({ id: 'breakups', text: b > 1 ? `You have disbanded ${b} times this fiscal year.` : b === 1 ? 'You have disbanded once this fiscal year.' : "You have never disbanded. That's a failure to iterate." });
    out.push({ id: 'cues', text: s.cuesMissed > 0 ? `${s.cuesMissed} missed cue${s.cuesMissed === 1 ? '' : 's'}.` : 'No missed cues. Nobody likes that.' });
    const fav = favoriteRiff({ vars });
    if (fav && riffs[fav]) { const n = s.riffs[fav]; out.push({ id: 'riff', text: `You have played ${riffs[fav].name} ${n === 1 ? 'once' : `${n} times`}. That is not a repertoire.` }); }
    out.push({ id: 'ledger', text: `Gross: $${money(s.earned || 0)}. Net: $0. I could not have planned it better.` });
    if (s.copsSpotted > 0) out.push({ id: 'cops', text: `You have made eye contact with ${s.copsSpotted} of our officers.` });
    if (s.brainThinks > 0) out.push({ id: 'thinks', who: 'phoenix', text: `Phoenix has thought ${s.brainThinks === 1 ? 'once' : `${money(s.brainThinks)} times`}. We pay for zero.` });
  }
  out.push({ id: 'sticky', who: 'sticky', text: "Sticky. I don't have a file on you. That's worse." });
  out.push({ id: 'diego', who: 'diego', text: 'Diego. Is that a visa or a coaster?' });
  return out;
}

/** The clipping. It is the one balloon that is not beige. */
export const CLIPPING = { id: 'clipping', who: 'phoenix', paper: true, text: '"I quit because they suck." \u2014 R., former drummer.' };
const DAD_PARTS = ['lead', 'drums', 'bass', 'guitar'];
const MIGRAINE = 'I want to make the loudest, most obnoxious noise possible until this whole empire gets a migraine.';

function ch09_dad() {
  let lines = [];
  let next = 0;
  let beige = 0;
  let queue = [];
  let said = 0;
  let supported = false;
  let asked = false;
  let clipped = false;
  let rage = 0;
  let loud = false;
  let covered = false;
  let taught = false;
  let parts = 0;
  /** What is sitting on whose row: uid -> { text, until }. The scene draws it and `m.covers` is where it looks. */
  const covers = {};
  const him = (m) => m.enemies().find((c) => c.id === 'dad');
  const mix = (m) => {
    m.emit({ type: 'music', mute: DAD_PARTS.slice(parts) });
  };
  const color = (m, n) => {
    const lucky = m.find('lucky');
    const was = beige;
    beige = Math.max(0, Math.min(DAD.agree[0], n));
    m.beige = beige;
    lucky.mix = (rage ? DAD.rage : 1) * (1 - DAD.dull * beige);
    if (beige !== was) m.emit({ type: 'beige', who: lucky.uid, value: beige, max: DAD.agree[0] });
  };
  const peel = (m, uid) => {
    if (!covers[uid]) return;
    delete covers[uid];
    m.emit({ type: 'balloon', act: 'peel', who: uid });
  };
  /** The migraine lands: whatever is still on the screen shakes loose, and the whole band is in the room. */
  const crack = (m) => {
    for (const uid of Object.keys(covers)) peel(m, uid);
    parts = DAD_PARTS.length;
    mix(m);
    m.text('Every pane of the window cracks. All of it stays in the frame.');
  };
  const comeback = (m) => {
    const [line] = COMEBACKS[said % COMEBACKS.length];
    m.setPart('lucky', { id: 'argue', label: 'ARGUE', tempt: true, desc: `"${line}"${said ? ' He likes it. He heals.' : ''}` });
  };
  /** The next thing out of his mouth, and whose row it is for. */
  const speak = (m) => {
    if (next >= lines.length) { lines = dadLines(m.vars, m.data.riffs || {}); next = 0; }
    const l = lines[next];
    next += 1;
    return l;
  };
  const aim = (m, l) => {
    const up = m.living('party').filter((c) => !hasStatus(c, 'POURED') && !hasStatus(c, 'HIDING'));
    const pool = up.length ? up : m.living('party');
    return pool.find((c) => c.id === l.who) || m.rng.pick(pool);
  };

  return {
    onStart(m) {
      m.covers = covers;
      m.beige = 0;
      lines = dadLines(m.vars, m.data.riffs || {});
      him(m).minHp = 1; // until the clipping has come
      comeback(m);
      mix(m);
      m.toast('He talks last. When the edge flashes, press Z to slap it.', TIP);
    },
    onRound(m, n) {
      if (n < 2 || asked || supported || beige < 1 || m.ended) return;
      const diego = m.find('diego');
      asked = true;
      if (diego && m.isAlive(diego)) m.say('diego', "They're going beige, man. Say something nice.");
      m.toast('Use a riff or an item on Lucky. It takes the beige off.', TIP);
    },
    onTurnStart(m, actor) {
      if (actor.id === 'lucky' && beige >= DAD.agree[0]) {
        m.say('lucky', 'I agree.');
        m.text('That was the turn.');
        color(m, DAD.agree[1]);
        actor.acted = true;
        return;
      }
      if (actor.id !== 'dad') return;
      const n = actor.hp * 2 > actor.maxHp ? DAD.talk[0] : DAD.talk[1];
      queue = [];
      if (!clipped && actor.hp < actor.maxHp * DAD.clip) {
        clipped = true;
        actor.minHp = 0;
        m.say('dad', 'Retention pulled it from a zine in Duluth. Even your drummer agrees with me.');
        queue.push({ ...CLIPPING });
      }
      while (queue.length < n) queue.push(speak(m));
      actor.encores = queue.length - 1;
    },
    onDecide(m, actor) {
      if (actor.id !== 'dad') return null;
      const l = queue.shift();
      if (!l) return { cmd: 'wait', line: '{name} checks his watch.' };
      const coward = hasStatus(actor, 'COWARD') && !l.paper;
      const t = aim(m, coward ? { who: 'phoenix' } : l);
      return { cmd: 'balloon', balloon: { ...l, who: t.uid, grow: Math.round(BALLOON.grow * (l.paper ? 0.5 : coward ? DAD.cowardGrow : 1)) } };
    },
    onBalloon(m, actor, a) {
      const b = a.balloon;
      const t = m.find(b.who);
      const slapped = a.slap === 'on';
      m.stats[slapped ? 'cuesHit' : 'cuesMissed'] += 1;
      if (slapped) {
        m.addToon(DAD.slap, 'slap');
        if (parts < DAD_PARTS.length) { parts += 1; mix(m); }
        if (!taught) { taught = true; m.text('The box tears off, and the rest of the sentence with it.'); }
      } else {
        if (!b.paper && t && m.isAlive(t)) { covers[t.uid] = { text: b.text, until: m.round + 1 }; m.emit({ type: 'balloon', act: 'land', who: t.uid, text: b.text }); }
        if (t && m.isAlive(t)) m.applyMove(actor, { id: 'balloon', name: 'Balloon', kind: 'skill', freq: 'NOISE', pow: DAD.pow, target: 'enemy', alwaysHit: true, noCrit: true }, [t], 'skill');
        if (t && !m.isAlive(t)) peel(m, t.uid);
        if (parts > 0) { parts -= 1; mix(m); }
        if (m.ended) return;
        color(m, beige + 1);
        if (beige === DAD.agree[0]) m.text('Lucky is beige all the way up.');
        if (!covered && covers.lucky) {
          covered = true;
          m.say('lucky', "I can't see my health.");
          m.say('dad', 'Your health is a benefit, Lucky. You can see it at open enrollment.');
        }
      }
      if (b.paper) {
        const lucky = m.find('lucky');
        m.vars.ch09_clippingFell = true;
        m.emit({ type: 'stage', fx: 'watcher', id: 'clipping', sprite: 'obj_clipping_floor', x: 128, y: 100 });
        m.text('It comes down on the carpet. Nobody steps on it.');
        if (!m.isAlive(lucky)) return;
        rage = m.round + 1;
        color(m, 0);
        lucky.takes = DAD.rage;
        lucky.moodWas = lucky.moodLock;
        lucky.moodLock = 'rage';
        m.updateMood(lucky);
        m.text('Lucky goes magenta. It hits harder, and so does everything else.');
      }
    },
    onPart(m, actor, part) {
      if (part.id !== 'argue') return;
      const [line, answer] = COMEBACKS[said % COMEBACKS.length];
      said += 1;
      m.say('lucky', line);
      m.say('dad', answer);
      const d = him(m);
      m.healHp(d, Math.round(d.maxHp * DAD.heal));
      if (said === 1) m.text('He likes it. He heals.');
      const px = m.find('phoenix');
      if (said === 3 && px && m.isAlive(px)) m.say('phoenix', "My brain thinks he's enjoying this.");
      comeback(m);
    },
    onAction(m, actor, a) {
      if (actor.side !== 'party' || m.ended) return;
      if (a.cmd === 'tune') peel(m, actor.uid);
      if (actor.id === 'lucky' || !['riff', 'item'].includes(a.cmd)) return;
      const { mode, targets } = m.targetsFor(actor.uid, a.cmd, a.riff || a.item);
      const forLucky = mode === 'party' || (mode === 'ally' && (a.target || targets[0]) === 'lucky');
      if (!forLucky) return;
      supported = true;
      peel(m, 'lucky');
      if (beige > 0) { color(m, beige - DAD.support); m.text(beige ? 'Some of the color comes back.' : 'Lucky is pink again.'); }
    },
    onDefeat(m, uid) {
      const c = m.find(uid);
      if (!c || c.id !== 'dad') { if (c) peel(m, uid); return; }
      if (loud) { crack(m); return; }
      // His last point of HP is not for hitting. It is for one line, and it is Lucky's.
      loud = true;
      c.hp = 1;
      queue = [];
      c.encores = 0;
      const lucky = m.find('lucky');
      if (lucky.ko) m.revive(lucky, Math.max(1, Math.floor(lucky.maxHp / 4)));
      lucky.takes = 0;
      m.setPart('lucky', null);
      m.setFinale({ who: 'lucky', id: 'migraine', label: 'NOISE', desc: MIGRAINE, word: 'migraine', move: { freq: 'NOISE', pow: 400 } });
    },
    onFinale(m) {
      if (!m.ended) m.finish('win');
    },
    onRoundEnd(m, n) {
      for (const [uid, c] of Object.entries(covers)) if (n >= c.until) peel(m, uid);
      if (!rage || n < rage) return;
      rage = 0;
      const lucky = m.find('lucky');
      lucky.takes = 0;
      lucky.moodLock = lucky.moodWas || null;
      m.updateMood(lucky);
      color(m, beige);
    },
  };
}

export const CH09_SCRIPTS = {
  ch09_four_headliners, ch09_ribbon, ch09_dad,
  ch09_turnstiles: noVisa(NO_VISA.turnstiles),
  ch09_open_plan: noVisa(NO_VISA.open_plan),
};
export default CH09_SCRIPTS;
