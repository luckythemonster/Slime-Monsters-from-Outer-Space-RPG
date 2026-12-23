// Chapter 5's scripted battles (docs/chapters/CH05_DESIGN.md "Battles"), keyed by encounter `script`.
// Same shape as ch01.js to ch04.js: each entry is a factory returning a fresh hooks object. Pure module: no Phaser.
//
//   ch05_the_audit     INTERN UNIT 74-B (KEVIN): answer the question in a complete sentence. Nobody has HP
import { TOPICS } from '../Cards.js';

/** Tutorial and help toasts are onboarding: beige (docs/STORY_BIBLE.md, "Lucky and the fourth wall"). */
const TIP = { tip: true };

/** The audit's own numbers. `findings` is what a turn of his is worth, by difficulty. */
export const AUDIT = { script: 100, limit: 100, findings: { easy: 14, normal: 25, hard: 34 }, slips: [66, 33] };
/** What he asks, over his head. The SETLIST says it too, beside his name. */
export const AUDIT_ASKS = { noise: 'Vzzt. Explain the noise.', lease: 'Vzzt. Explain the lease.', metrics: 'Vzzt. Explain the metrics.' };
export const AUDIT_LINES = [
  { text: 'Vzzt... Processing bandwidth?' },
  { text: 'Vzzt. Please rephrase in the form of a deliverable.' },
  { text: 'My form does not have a box for that.' },
  { text: 'I have to put something in the box.', small: true },
];
/** The person under the voice, twice. */
export const AUDIT_SLIPS = { 66: 'Is that bread?', 33: "I'm not supposed to use the elevator." };

/**
 * `ch05_the_audit`: Phoenix, alone and cyan, against a form. SCRIPT is how much of the robot voice Kevin has left.
 * FINDINGS is the band's: every turn he gets to write something down adds to it, and at 100 the lease is void. A
 * sentence takes its weight off SCRIPT. One that answers what he asked is half again, and he is PROCESSING. The first
 * sentence of the fight always does that. At SCRIPT 0 there is one card left, and it is his name.
 */
function ch05_the_audit() {
  let script = AUDIT.script;
  let findings = 0;
  let sentences = 0;
  let wrote = 0;
  let last = null;
  let over = false;
  const slipped = new Set();
  const kevin = (m) => m.enemies().find((c) => c.id === 'kevin');
  const bars = (m) => {
    m.setStageBar('left', { label: 'SCRIPT', value: script, max: AUDIT.script, color: 'white' });
    m.setStageBar('right', { label: 'FINDINGS', value: findings, max: AUDIT.limit, color: 'orange' });
  };
  const ask = (m) => {
    const topics = Object.keys(TOPICS).filter((t) => t !== last);
    last = m.rng.pick(topics);
    m.cardTopic = last;
    m.setSetlistNote({ text: `ASKS: ${TOPICS[last]}` });
    const k = kevin(m);
    if (k) m.emit({ type: 'bubble', who: k.uid, text: AUDIT_ASKS[last], state: last, beside: true });
  };
  return {
    onStart(m) {
      m.finisher = { id: 'kevin', label: 'KEVIN', ready: false, reason: 'He still has a script.' };
      bars(m);
      m.toast('He asks. Answer in a complete sentence: one opener, one subject, one closer.', TIP);
      m.toast('A subject about what he asked is worth more, and he loses his turn.', TIP);
    },
    onRound(m) {
      if (script > 0) ask(m);
      else { m.cardTopic = null; m.setSetlistNote({ text: 'ASKS: NOTHING' }); }
    },
    onCards(m, actor, said) {
      if (over) return;
      const k = kevin(m);
      const before = script;
      script = Math.max(0, script - said.value);
      bars(m);
      const stun = said.sentence && (said.match || sentences === 0);
      if (said.sentence) sentences += 1;
      if (!said.sentence) m.text('That is not a sentence. He waits for the rest of it.');
      else if (said.match) m.text('That is what he asked.');
      else if (said.heard.length) m.text('He has heard that word.');
      if (script <= 0) {
        // Nothing left to read from. He does not write anything down again.
        m.finisher.ready = true;
        m.finisher.reason = null;
        m.cardTopic = null;
        m.setSetlistNote({ text: 'ASKS: NOTHING' });
        if (k) { m.emit({ type: 'bubble', who: k.uid, text: null }); m.inflict(k, 'PROCESSING', 1); }
        m.text('He looks at the clipboard. There is nothing else on it.');
        return;
      }
      for (const at of AUDIT.slips) {
        if (before > at && script <= at && !slipped.has(at)) {
          slipped.add(at);
          if (k) m.emit({ type: 'anim', who: k.uid, key: 'slip' });
          m.say('kevin', AUDIT_SLIPS[at], { portrait: 'kevin_person', small: true, slip: true });
          break;
        }
      }
      if (stun && k) m.inflict(k, 'PROCESSING', 1);
    },
    onAction(m, actor, a) {
      if (over || actor.id !== 'kevin' || a.cmd !== 'skill') return;
      const line = AUDIT_LINES[wrote % AUDIT_LINES.length];
      wrote += 1;
      m.say('kevin', line.text, line.small ? { small: true } : {});
      findings = Math.min(AUDIT.limit, findings + (AUDIT.findings[m.difficulty] ?? AUDIT.findings.normal));
      bars(m);
      if (findings >= AUDIT.limit) { over = true; m.text('FINDINGS: 100. The lease is void.'); m.finish('lose'); }
    },
    // The comic's page 19. Phoenix does not raise their voice.
    onFinisher(m) {
      over = true;
      const cyan = { portrait: 'phoenix_cyan' };
      m.say('phoenix', 'Negative, Intern Unit. You have misread the localized paradigm. There was no anomaly.', cyan);
      m.say('phoenix', 'We were proactively beta-testing a disruptive audio-wellness initiative to maximize tenant-retention bandwidth.', cyan);
      m.say('kevin', 'Vzzt... Processing bandwidth?');
      m.say('phoenix', 'Exactly. We are synergizing our holistic silence deliverables to align with Vanguard core competencies. Writing us up would negatively impact your quarterly synergy metrics, Kevin.', cyan);
      const k = kevin(m);
      if (k) m.emit({ type: 'anim', who: k.uid, key: 'drop' });
      m.emit({ type: 'sfx', name: 'pen_drop' });
      m.say('kevin', 'My... my metrics?', { portrait: 'kevin_person', small: true });
      if (k) m.emit({ type: 'anim', who: k.uid, key: 'hand' });
      m.say('phoenix', 'Close the ticket, Kevin. Let\'s touch base offline in Q4. Pivot.', cyan);
      m.finish('win');
    },
    /** What the tests read. */
    debug: () => ({ script, findings, sentences, wrote, topic: last }),
  };
}

/**
 * THE OSMIUM DOZEN (docs/chapters/CH05_DESIGN.md, BOSS 2). The rules are the model's (Hush.js); this is what is said.
 * Nobody talks. The tips say what the hands do, once each.
 */
function ch05_osmium_dozen() {
  return {
    onStart(m) {
      m.toast('There is nothing to hear. The lamp is the beat. Every arrow is a machine about to sound.', TIP);
      m.toast('LEFT stomps a closed one. UP smothers an open one. RIGHT rips the wires.', TIP);
      m.toast('Late, early or wrong lights a letter. Ten letters and the building hears it.', TIP);
    },
    onHushWave(m, n) {
      m.toast(n === 1 ? 'Four more. These take two each.' : 'The last four. Three each.', TIP);
    },
    onHushLast(m) {
      m.toast('Do not move.', TIP);
    },
  };
}

/** `ch05_second_floor`: two Decibel Meters and a Smart Lock. What a lit letter costs, said once. */
function ch05_second_floor() {
  return {
    onStart(m) {
      m.text('The second floor. Two meters and a lock. They were installed for your comfort.');
      m.toast('A Decibel Meter hits harder for every letter that is lit. Quiet starves it.', TIP);
      const sticky = m.find('sticky');
      const kit = sticky ? m.riffMenu(sticky.uid).filter((r) => r.id === 'stomp' || r.id === 'smother').map((r) => r.id.toUpperCase()) : [];
      m.toast(`${kit.length ? `${kit.join(' and ')} light nothing` : "Phoenix's MEMO lights nothing"}. TUNE puts a letter out.`, TIP);
    },
  };
}

/** `ch05_recycling`: a Suggestion Box between two Decibel Meters. */
function ch05_recycling() {
  return { onStart(m) { m.text('A Suggestion Box. It has been full since the building went up.'); } };
}

/** What the Boiler's word drops to when it vents. */
export const BOILER_REST = 3;

/**
 * `ch05_boiler`: one enemy, one note. It lights two letters at the end of every round. The tenth letter is not a Shush in
 * here: it is the vent, on everyone, and the word drops to three.
 */
function ch05_boiler() {
  let full = false;
  let venting = false;
  return {
    onStart(m) {
      m.text('It has been humming one note since the building went up. Nobody ever audited it.');
      m.toast('The Boiler lights two letters a round. When the word is full, it vents. TUNE puts letters out.', TIP);
    },
    onRoundEnd(m) {
      const b = m.living('enemy')[0];
      if (!b || !m.noise) return;
      m.text('One note.');
      m.emit({ type: 'sfx', name: 'amp_hum' });
      // The round's end puts the map's `decay` out: this is on top of that, so the note really is two a round.
      m.addNoise(2 + (m.noise.decay || 0), 'boiler');
      if (full) vent(m, b);
    },
    onNoise(m, letters) {
      if (letters < m.noise.max) return;
      m.noise.pending = false;
      full = true;
    },
    onAction(m) {
      const b = m.living('enemy')[0];
      if (full && b) vent(m, b);
    },
  };
  function vent(m, b) {
    if (venting) return;
    venting = true;
    full = false;
    m.addNoise(BOILER_REST - m.noise.letters, 'vent');
    m.act(b.uid, { cmd: 'skill', skill: 'vent' });
    venting = false;
  }
}

export const CH05_SCRIPTS = { ch05_the_audit, ch05_second_floor, ch05_recycling, ch05_boiler, ch05_osmium_dozen };
export default CH05_SCRIPTS;
