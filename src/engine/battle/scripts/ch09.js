// Chapter 9's scripted battles (docs/chapters/CH09_DESIGN.md "Battles"), keyed by encounter `script`.
// Same shape as ch01.js to ch08.js: each entry is a factory returning a fresh hooks object. Pure module: no Phaser.
//
//   ch09_four_headliners   THE THIRD BASEMENT: a set with four of her in it, a string a round. QUIET, then LOUD

import { makePit } from '../Pit.js';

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

export const CH09_SCRIPTS = { ch09_four_headliners };
export default CH09_SCRIPTS;
