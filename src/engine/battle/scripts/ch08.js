// Chapter 8's scripted battles (docs/chapters/CH08_DESIGN.md "Battles"), keyed by encounter `script`.
// Same shape as ch01.js to ch07.js: each entry is a factory returning a fresh hooks object. Pure module: no Phaser.
//
//   ch08_heavy         every fight near Kurt: the slowest goes first (the encounter's `"order": "heavy"`)
//   ch08_model_home    THE MODEL HOME: shut until its own turn, and open until the round ends
//   ch08_vfw_set       THE VFW: somebody is mixing. The quietest of them goes up, the loudest comes down
//   ch08_duel          SLUDGE DUEL II: his bar moves now, and emptying it loses. The four parts win it

import { hasStatus } from '../statuses.js';

/** Tutorial and help toasts are onboarding: beige (docs/STORY_BIBLE.md, "Lucky and the fourth wall"). */
const TIP = { tip: true };
const DEADPAN = { portrait: 'phoenix_deadpan' };

/** Somebody on their feet says something. */
const line = (m, who, text, opts = {}) => {
  const c = m.find(who);
  if (c && m.isAlive(c)) m.say(who, text, opts);
};

/** The rule of the core, said once in the game. */
function heavyTip(m) {
  if (m.flags.ch08_heavyTip) return;
  m.flags.ch08_heavyTip = true;
  m.toast('HEAVY. The slowest goes first.', TIP);
}

function ch08_heavy() { return { onStart: heavyTip }; }

/** The door's DEF, shut and open. */
export const DOOR = { shut: 110, open: 0 };

/** The first thing somebody in the band can play that puts TEMPO DOWN on an enemy: `{ who, riff }`, or null. */
function slower(m) {
  const slows = (r) => [r.status, ...(r.statuses || [])].some((s) => s && s.id === 'TEMPO_DOWN');
  const all = m.living('party').flatMap((c) => m.riffMenu(c.uid).filter((r) => slows(m.data.riffs[r.id] || {})).map((riff) => ({ who: c, riff })));
  return all.find((x) => !x.riff.disabled) || all[0] || null;
}

/**
 * The fight teaches itself, every time it is tried, so what has been said is kept here and not in the save. The door is
 * written under the SETLIST. Each step is said when it happens: a hit on the door while it is shut, the round it opens
 * too late, the riff that slows the house, the house slowed, the door open with the band still to play.
 */
function ch08_model_home() {
  const said = new Set();
  let gotIn = false;
  let wasSlow = false;
  const it = (m) => m.enemies().find((c) => c.id === 'model_home');
  const slow = (h) => hasStatus(h, 'TEMPO_DOWN');
  const once = (m, key, text) => { if (!said.has(key)) { said.add(key); m.toast(text, TIP); } };
  const door = (m, h, open) => {
    m.setSetlistNote({ text: open ? 'DOOR: OPEN' : 'DOOR: SHUT' });
    if (h.open === open) return;
    h.open = open;
    h.def = open ? DOOR.open : DOOR.shut;
    m.emit({ type: 'pose', who: h.uid, key: open ? 'open' : 'shut' });
  };
  const howTo = (m) => {
    const x = slower(m);
    m.toast(x ? `${x.who.name}'s ${x.riff.label.toUpperCase()} slows the house. TEMPO DOWN makes it go first.` : 'TEMPO DOWN on the house makes it go first.', TIP);
  };
  return {
    onStart(m) {
      heavyTip(m);
      const h = it(m);
      h.open = false;
      h.def = DOOR.shut;
      m.setSetlistNote({ text: 'DOOR: SHUT' });
    },
    onRound(m, n) {
      const h = it(m);
      if (!h || !m.isAlive(h)) return;
      if (n > 1) { m.emit({ type: 'sfx', name: 'door_slam' }); m.text(gotIn ? 'The door is shut.' : 'The door shuts. Nobody got in.'); }
      gotIn = false;
      door(m, h, false);
      if (wasSlow && !slow(h)) m.text('The house is back up to speed.');
      wasSlow = slow(h);
      if (said.has('slow') || n % 2) return;
      if (n === 2) line(m, 'phoenix', "My brain thinks slow goes first here. If the house was slower, it'd have to open up before we hit it.", DEADPAN);
      howTo(m);
    },
    onTurnStart(m, actor) {
      if (actor.id !== 'model_home') return;
      door(m, actor, true);
      m.text('The door opens. You can see the kitchen.');
      const left = m.order.slice(m.turnIndex + 1).some((u) => { const c = m.find(u); return c && c.side === 'party' && m.isAlive(c); });
      if (left) once(m, 'open', 'The door is OPEN until the round ends. Hit it now.');
    },
    onAction(m, actor) {
      const h = it(m);
      if (actor.side !== 'party' || !h || !m.isAlive(h)) return;
      if (h.open) gotIn = true;
      else if (h.hp < h.maxHp) once(m, 'shut', "The door is SHUT. Hits barely count. It opens on the house's turn.");
      if (slow(h)) { wasSlow = true; once(m, 'slow', 'The house is slow. Next round it goes first, and the door opens first.'); }
    },
  };
}

/**
 * The numbers of the duel (docs/chapters/CH08_DESIGN.md "ch08_duel").
 * `carry`: how much of Chapter 6's damage is already off his bar, and the most of it. `cut`: what one matched part takes
 * off the dirge. `thanks`: what he gets back when all four are right, as a share of his whole bar.
 */
export const DUEL = {
  carry: 0.4, carryMax: 1500, slow: { on: 7, off: 3 }, commune: 6, rest: [2, 4, 6], drone: 1.5, droneRounds: 4,
  dirge: 90, cut: 0.2, thanks: 0.03, restHit: 60,
};
export const DEAF_LINE = "He can't hear you. It's the volume.";

/** What Diego says to him, in order. The last one repeats. */
export function handles({ tried = false, record = false } = {}) {
  return [
    ...(tried ? [] : [{ text: "Hey, man. It's us." }]),
    { text: "It's a good chord. It's just carrying a lot." },
    ...(record ? [{ text: 'We have your record, man.', times: 2, note: true }] : []),
    { text: "You didn't break it by yourself." },
    { text: "Nobody told you God wanted it, man. A guy with a yacht did." },
  ];
}

/** Each part's voice in the song (src/audio/songs/ch08_duel.js). Sticky's is the wind: it stops when he rests. */
const VOICES = { lucky: 'answer', phoenix: 'drone', diego: 'voice' };

export const PARTS = {
  sticky: { id: 'rest', label: 'REST', input: 'rest', desc: 'One bar. Press nothing.' },
  phoenix: { id: 'drone', label: 'DRONE', desc: 'One key, held under his chord.' },
  diego: { id: 'commune', label: 'COMMUNE', desc: 'Say one thing to him.' },
  lucky: { id: 'slow', label: 'SLOW BEAT', input: 'slow', desc: 'Hold as his arm comes up. Let go when it lands.' },
};

function ch08_duel() {
  let planet = 0;
  let right = new Set();
  let restRow = 0;
  let droneLeft = 0;
  let said = 0;
  let lines = handles();
  let atRoundStart = 0;
  let cracks = 0;
  const warned = new Set();
  const kurt = (m) => m.enemies().find((c) => c.id === 'kurt_grief');
  const share = (k) => k.hp / k.maxHp;
  const cracksAt = (k) => [0.75, 0.5, 0.25].filter((s) => share(k) < s).length;
  const bars = (m) => {
    const k = kurt(m);
    m.setStageBar('left', { label: 'KURT', value: Math.ceil(share(k) * 100), max: 100, color: 'orange', at: 'top' });
    m.setStageBar('right', { label: 'PLANET', value: planet, max: 100, color: 'green', at: 'top' });
  };
  const ground = (m) => {
    cracks = cracksAt(kurt(m));
    m.vars.ch08_planet = Math.min(100, Math.floor(planet));
    m.emit({ type: 'ground', cracks, planet: Math.min(100, planet) });
  };
  /** The song is his chord, and whatever the band got right this round. */
  const mix = (m) => m.emit({ type: 'music', mute: [...Object.entries(VOICES).filter(([who]) => !right.has(who)).map(([, v]) => v), ...(right.has('sticky') ? ['wind'] : [])] });
  /** Punk only goes down here. */
  const settleToon = (m) => {
    const cap = Math.max(0, Math.round(50 * (1 - planet / 100)));
    if (m.meter > cap) m.setMeter(cap, { source: 'chord' });
    m.meterCap = m.meter;
  };
  const add = (m, n) => {
    planet = Math.min(100, planet + n * (droneLeft > 0 ? DUEL.drone : 1));
    bars(m);
    ground(m);
    settleToon(m);
  };
  const match = (m, who) => { right.add(who); mix(m); };
  const won = (m) => {
    if (planet < 100 || m.ended) return;
    m.setMeter(0, { source: 'chord' });
    m.vars.ch08_lost = null;
    m.finish('win');
  };
  const hurt = (m) => kurt(m).hp < atRoundStart;
  return {
    onStart(m) {
      const k = kurt(m);
      heavyTip(m);
      m.vars.ch08_lost = null;
      const before = Math.min(DUEL.carryMax, Math.floor((m.vars.ch06_dealt || 0) * DUEL.carry));
      k.hp = k.maxHp - before;
      atRoundStart = k.hp;
      lines = handles({ tried: !!m.flags.ch06_talkedKurt, record: !!m.flags.ch08_hasRecord });
      for (const [who, part] of Object.entries(PARTS)) m.setPart(who, part);
      m.meterCap = m.meter;
      bars(m);
      ground(m);
      mix(m);
      if (before > 0) line(m, 'diego', 'That part was us, man.');
    },
    onRound(m) {
      right = new Set();
      atRoundStart = kurt(m).hp;
      const phoenix = m.find('phoenix');
      if (!phoenix || !m.isAlive(phoenix)) droneLeft = 0;
      m.setPart('phoenix', droneLeft > 0
        ? { ...PARTS.phoenix, id: 'hold', label: 'HOLD', desc: `The key is still down. ${droneLeft} more.` }
        : PARTS.phoenix);
      mix(m);
    },
    onPart(m, actor, part, a) {
      const k = kurt(m);
      if (part.id === 'rest') {
        if (a.pressed) {
          restRow = 0;
          m.text('Sticky played it.');
          m.applyMove(actor, { id: 'rest_miss', name: 'CLANG', kind: 'riff', freq: 'NOISE', pow: DUEL.restHit, target: 'enemy', alwaysHit: true }, [k], 'riff');
        } else {
          m.text(restRow === 0 ? 'Sticky does not play.' : 'Sticky does not play that either.');
          add(m, DUEL.rest[Math.min(restRow, DUEL.rest.length - 1)]);
          restRow += 1;
          match(m, 'sticky');
        }
      } else if (part.id === 'drone' || part.id === 'hold') {
        if (droneLeft <= 0) { droneLeft = DUEL.droneRounds; m.emit({ type: 'sfx', name: 'drone_on' }); m.text('One key, under his chord.'); } else m.text('Phoenix keeps it down.');
        match(m, 'phoenix');
      } else if (part.id === 'commune') {
        if (hurt(m)) { m.text(DEAF_LINE); } else {
          const l = lines[Math.min(said, lines.length - 1)];
          said += 1;
          m.say('diego', l.text);
          m.emit({ type: 'anim', who: k.uid, key: 'look' });
          if (l.note) { m.emit({ type: 'sfx', name: 'kurt_note' }); m.text('Kurt: one note.'); }
          add(m, DUEL.commune * (l.times || 1));
          match(m, 'diego');
        }
      } else if (part.id === 'slow') {
        const on = a.timing === 'on';
        m.emit({ type: 'sfx', name: on ? 'kurt_chord_far' : 'slow_miss' });
        m.text(on ? 'It lands when his does.' : a.timing === 'early' ? 'Early. He is not there yet.' : 'Late. He is already past it.');
        add(m, on ? DUEL.slow.on : DUEL.slow.off);
        if (on) match(m, 'lucky');
      }
      won(m);
    },
    onAction(m, actor, a) {
      const k = kurt(m);
      if (!k || m.ended) return;
      if (actor.side === 'party' && actor.id === 'sticky' && (!a || !['part', 'item', 'tune'].includes(a.cmd))) restRow = 0;
      bars(m);
      const was = cracks;
      if (cracksAt(k) !== was) { ground(m); if (cracks > was) m.emit({ type: 'sfx', name: 'ground_crack' }); }
      if (actor.side !== 'party' || k.hp >= atRoundStart || k.ko) return;
      if (!warned.has('first')) { warned.add('first'); line(m, 'phoenix', 'My brain thinks the ground did that.', DEADPAN); return; }
      const s = share(k);
      if (s < 0.25 && !warned.has(25)) {
        for (const w of [75, 50, 25]) warned.add(w);
        m.emit({ type: 'music', mute: ['chord', 'low', 'wind', ...Object.values(VOICES)] });
        m.text('For a bar there is nothing under you.');
        for (const who of Object.keys(PARTS)) m.setPart(who, { glow: true });
      } else if (s < 0.5 && !warned.has(50)) {
        warned.add(75); warned.add(50);
        line(m, 'diego', "Man. We're standing on what you're hitting.");
      } else if (s < 0.75 && !warned.has(75)) {
        warned.add(75);
        m.setPart('sticky', { glow: true });
      }
    },
    onTurnStart(m, actor) {
      if (actor.id !== 'kurt_grief') return;
      const pow = Math.max(1, Math.round(DUEL.dirge * (1 - DUEL.cut * right.size)));
      actor.skills = { ...actor.skills, dirge: { ...actor.skills.dirge, pow } };
    },
    onDefeat(m, uid) {
      if (m.find(uid).id !== 'kurt_grief') return;
      m.vars.ch08_lost = 'broke';
      bars(m);
      ground(m);
    },
    onRoundEnd(m) {
      const k = kurt(m);
      if (m.ended || !k || k.ko) return;
      if (droneLeft > 0) droneLeft -= 1;
      if (right.size >= 4) {
        m.healHp(k, Math.floor(k.maxHp * DUEL.thanks));
        m.text('A crack closes.');
        bars(m);
        ground(m);
      }
    },
  };
}

/** The mix (CH08_DESIGN "ch08_vfw_set"): what a fader does to the damage of whoever is on it. */
export const MIX = { up: 1.3, down: 0.85, order: ['lucky', 'phoenix', 'diego', 'sticky'] };

function ch08_vfw_set() {
  const did = {};
  let before = 0;
  const left = (m) => m.enemies().reduce((n, e) => n + Math.max(0, e.hp), 0);
  const set = (m, up, down) => {
    for (const c of m.party()) c.mix = c.id === up ? MIX.up : c.id === down ? MIX.down : 1;
    m.emit({ type: 'mix', up, down });
  };
  return {
    onStart(m) { m.emit({ type: 'mix', up: null, down: null }); },
    onRound(m, n) {
      const up = (id) => { const c = m.find(id); return !!c && m.isAlive(c); };
      const here = MIX.order.filter(up);
      if (n === 1) {
        line(m, 'lucky', 'More guitar!');
        set(m, 'lucky', 'diego');
        m.text('A voice from the dark: "Turn down."');
        if (up('diego')) m.text('Diego looks behind him. He is the only one there. He turns down.');
      } else if (here.length > 1) {
        // He listened to the last round. Ties go to whoever stands further left on the board.
        const by = [...here].sort((a, b) => (did[a] || 0) - (did[b] || 0));
        set(m, by[0], by[by.length - 1]);
      } else set(m, null, null);
      for (const id of MIX.order) did[id] = 0;
    },
    onTurnStart(m) { before = left(m); },
    onAction(m, actor) {
      if (actor.side !== 'party') return;
      did[actor.id] = (did[actor.id] || 0) + Math.max(0, before - left(m));
      before = left(m);
    },
    onToon(m, level) {
      if (level === 2) m.text('The pit is one man. He stands up.');
    },
  };
}

export const CH08_SCRIPTS = { ch08_heavy, ch08_model_home, ch08_vfw_set, ch08_duel };
export default CH08_SCRIPTS;
