// Chapter 7's scripted battles (docs/chapters/CH07_DESIGN.md "Battles"). Keyed by encounter `script`. Pure module.
//
//   ch07_first_drone   three Salvage Drones, and what is where RIFF was
//   ch07_scene_study   three drones that only stay down for the right person
//   ch07_repo_mech     the walker, the swarm, and the first swing
import { learnClause } from '../../Terms.js';

/** Tutorial and help toasts are onboarding: beige (docs/STORY_BIBLE.md, "Lucky and the fourth wall"). */
const TIP = { tip: true };

function ch07_first_drone() {
  return {
    onStart(m) {
      m.toast('No guitar. TERMS is where RIFF was. More words hit harder and cost more Breath.', TIP);
    },
  };
}

/** SCENE STUDY: the six orders three people can go in. The save keeps the one Shannon picked. */
export const SCENE_ORDERS = [
  ['diego', 'phoenix', 'lucky'], ['diego', 'lucky', 'phoenix'], ['phoenix', 'diego', 'lucky'],
  ['phoenix', 'lucky', 'diego'], ['lucky', 'phoenix', 'diego'], ['lucky', 'diego', 'phoenix'],
];
/** What a drone gets back up with when the wrong person ends it. */
export const SCENE_UP = 1 / 3;
/** Borrowed drones pull their punches: the scene is about the order, whichever order the save got. */
export const SCENE_ATK = 0.75;

function ch07_scene_study() {
  let order = SCENE_ORDERS[0];
  let at = 0;
  let missed = false;
  const prompted = new Set();
  // The names still to come, on the slip beside the SETLIST.
  const slip = (m) => m.setSetlistNote(at < order.length ? { text: order.slice(at).map((id) => `${id.toUpperCase()}.`).join(' ') } : null);
  return {
    onStart(m) {
      if (!SCENE_ORDERS[m.vars.ch07_sceneOrder]) m.vars.ch07_sceneOrder = Math.floor(m.rng.float() * SCENE_ORDERS.length);
      order = SCENE_ORDERS[m.vars.ch07_sceneOrder];
      for (const e of m.living('enemy')) e.atk = Math.round(e.atk * SCENE_ATK);
      slip(m);
      m.toast('The slip is the order. A drone stays down for the next name on it, and for nobody else.', TIP);
    },
    onRound(m) {
      // Nobody else can give the exit: whoever is next is helped up for it, once each.
      const next = m.find(order[at]);
      if (!next || !next.ko || prompted.has(next.id)) return;
      prompted.add(next.id);
      m.say('shannon', "You're on. Get up.");
      m.revive(next, Math.max(1, Math.floor(next.maxHp / 4)));
    },
    onDefeat(m, uid) {
      const t = m.find(uid);
      if (!t || t.side !== 'enemy') return;
      if (t.lastBy === order[at] && !t.stacked) {
        at += 1;
        slip(m);
        if (at >= order.length) m.say('shannon', '...That was a scene.');
        return;
      }
      t.hp = Math.max(1, Math.floor(t.maxHp * SCENE_UP));
      m.emit({ type: 'heal', target: t.uid, amount: t.hp });
      if (missed) m.text('Back to one.');
      else m.say('shannon', 'Back to one.');
      missed = true;
    },
  };
}

/**
 * The forge bar: what a round is worth, what a word nobody has heard is worth, and where it is full. The walker's
 * notices, in the order it reads them. `bits`: the most Salvage Bits there is room for.
 */
export const REPO = { round: 11, word: 1.2, full: 100, bits: 3, toon: 50, notices: ['property', 'as_is', 'subject_to_change', 'no_refunds', 'offer_expired'] };
/** The first swing (POW and all). */
export const GUITAR_SWING = { freq: 'HIGH', pow: 1400, crit: true };

function ch07_repo_mech() {
  let bar = 0;
  let stamped = false;
  let held = false;
  let nudged = false;
  let shouted = 0; // the round Lucky last shouted in
  let born = false;
  const mech = (m) => m.find('repo_mech');
  const show = (m) => m.setStageBar('left', { label: 'HUBCAP', value: Math.min(REPO.full, bar), max: REPO.full, color: 'pink' });

  // The bar is full. Everything stops.
  const birth = (m) => {
    if (born || m.ended) return;
    born = true;
    const lucky = m.find('lucky');
    m.emit({ type: 'sfx', name: 'hubcap_bell' });
    m.text('A sound like a church bell in a car wash.');
    m.setStageBar('left', null);
    if (lucky.ko) m.revive(lucky, Math.max(1, Math.floor(lucky.maxHp / 4)));
    m.say('sticky', 'CLANK!');
    m.equipNow('lucky', 'hubcap_guitar');
    const walker = mech(m);
    if (walker) walker.minHp = 0;
    m.setFinale({ who: 'lucky', id: 'guitar_swing', label: 'GUITAR SWING', style: 'swing', word: 'wraaang', move: GUITAR_SWING });
  };
  const fill = (m, n) => {
    if (born) return;
    bar += n;
    show(m);
    // His hammer gets faster as it fills.
    for (let i = 0; i <= Math.min(2, Math.floor(bar / 34)); i++) { if (i) m.wait(110); m.emit({ type: 'sfx', name: 'hammer' }); }
    if (bar >= REPO.full) birth(m);
  };

  return {
    onStart(m) {
      m.meterFloor = REPO.toon;
      m.emit({ type: 'thin', n: 2 });
      show(m);
      m.text('Behind the band, Sticky does not look up.');
    },
    onClause(m, actor, line, stamps) {
      shouted = m.round;
      if (born) return;
      if (stamps.length && !stamped) {
        stamped = true;
        m.say('repo_mech', 'THE TERMS ARE ACCEPTABLE.');
        m.toast('It accepts anything it has heard before. Say something new.', TIP);
      }
      // Nothing in the line was new: something small agrees with it.
      if (!line.words && m.living('enemy').filter((e) => e.id === 'salvage_bit').length < REPO.bits) {
        m.spawn('salvage_bit');
        m.text('Another Salvage Bit agrees.');
      }
      if (line.words) fill(m, line.words * REPO.word);
    },
    onAction(m) {
      const walker = mech(m);
      if (born || held || !walker || walker.hp > 1) return;
      held = true;
      m.say('repo_mech', 'IT IS AN ASSET. IT CANNOT BE TOTALED. ONLY REPOSSESSED.');
    },
    onRoundEnd(m, n) {
      if (born) return;
      const walker = mech(m);
      const next = REPO.notices.find((id) => !(m.vars.terms || []).includes(id));
      if (walker && next && learnClause(m.vars, m.data, next)) {
        const { text } = m.data.terms.clauses[next];
        m.say('repo_mech', `${text}.`);
        m.toast(`Read: ${text}`);
      }
      if (n >= 3 && shouted < n && !nudged) {
        nudged = true;
        m.say('shannon', "Louder. They can't hear you in the back.");
      }
      fill(m, REPO.round);
    },
    onFinale(m) {
      m.emit({ type: 'thin', n: 0 });
      if (m.ended) return;
      for (const e of m.living('enemy').filter((x) => x.id === 'salvage_bit')) m.leave(e, 'leave');
      m.text('The swarm lets go of everything at once.');
      m.finish('win');
    },
  };
}

export const CH07_SCRIPTS = { ch07_first_drone, ch07_scene_study, ch07_repo_mech };
export default CH07_SCRIPTS;
