// BattleModel: PURE battle rules (docs/ARCHITECTURE.md §8 + design_systems.md "Battle system").
// No Phaser. The scene drives it:
//
//   const model = new BattleModel({ encounter, party, enemies, data, rng, meter, flags, script, inventory });
//   model.start();
//   while (!model.result) {
//     const turn = model.advance();                 // null when the battle ended
//     if (!turn) break;
//     if (turn.prompt) { turn.prompt.resolve(await askChoice(turn.prompt.options)); continue; }  // a scripted choice
//     const action = turn.needsInput ? await askPlayer(turn.actor) : model.decide(turn.actor);
//     model.act(turn.actor.uid, action);
//     animate(model.drain());                        // presentation events (see EVENT_TYPES)
//   }
//
// Combatants (party seeds come from setup.js `partySeeds`, enemies from enemies.json + per-encounter
// overrides) are plain objects: { uid, id, side, slot, name, hp, maxHp, amp, maxAmp, atk, def, spd, lck,
// status: [{id, turns}], ko, fled, offPanel, acted, tuning, auto, minHp, controllable, riffs, syncs, … }.
import { makeRng } from './rng.js';
import * as F from './formulas.js';
import { STATUS, applyStatus, removeStatus, clearStatuses, hasStatus, hasFlag, tickRound, statusMods, buffs, statusId, damageTakenMult, pinnedReason, statusDeductible, strongestBuff } from './statuses.js';
import { slotsOf } from '../Party.js';
import { coverFor } from '../Covers.js';
import { CardHand } from './Cards.js';
import { HushBar, HUSH } from './Hush.js';
import * as AI from './BattleAI.js';
import { DIFFICULTIES, DEFAULT_DIFFICULTY, difficultyOf, scaleEnemyHp } from './difficulty.js';
import { isBrainThinks } from '../Stats.js';
import { setlistOf, songOfRound } from '../Setlist.js';
import { BREATH, VOICE_ATK, bankOf, clauseOf, lineMax, lineOf, maxBreath, termsOn, voiceNodes } from '../Terms.js';

export const EVENT_TYPES = [
  'start', 'round', 'setlist', 'turn', 'text', 'say', 'caption', 'toast', 'anim', 'damage', 'heal', 'amp', 'meter', 'toon',
  'transform', 'status', 'ko', 'join', 'leave', 'spawn', 'scan', 'word', 'background', 'uiTear', 'lockInput', 'prompt',
  'music', 'sfx', 'shake', 'flash', 'wait', 'win', 'lose', 'flee', 'reward', 'levelup', 'mood', 'skip',
  'timing', 'lock', 'lockBreak', 'rally', 'groove', 'stage', 'plan', 'roundEnd', 'sync',
  // Chapter 3: the noise meter and the Shush, TALK and bars, BAJONKA.
  'noise', 'shush', 'bubble', 'talk', 'bar', 'legend', 'bajonka', 'stack', 'serve',
  // Chapter 3, the mansion: the 13-step grid, cracks in what is rated for four-four, the stage bars.
  'grid', 'crack', 'stageBar',
  // Chapter 4: a volley of word objects with a dodge each; a schedule four ahead, the X lamps on the judges' table.
  'volley', 'schedule', 'strike',
  // Chapter 5: cards said out loud; the silent bar (a hit, a miss, a wave, the last one).
  'cards', 'hush',
  // Chapter 6: the letters of the chord in the sky; the last command in the window.
  'letter', 'finale',
  // Punk 2 and 3: a word that bounces onto the next enemy; a knockout the meter paid for.
  'bounce', 'toonSave',
  // Chapter 7: Lucky's Breath; a clause that has landed on the stage; ACCEPTED.
  // An instrument put in somebody's hands in the middle of a fight; how many voices the song has given up.
  'breath', 'clause', 'accepted', 'note', 'equip', 'thin',
];
/** A lean in a fight (docs/chapters/CH06_DESIGN.md E6-2): what PHYS does thrown downhill and thrown uphill. */
export const LEAN_DOWN = 1.5;
export const LEAN_UP = 2 / 3;
export const LEAN_NOTES = { party: 'DOWNHILL: YOU', enemy: 'DOWNHILL: THEM' };
/** GRINDING: the share of max HP that comes off at the end of a round with no thirteen in it. */
export const GRINDING_PCT = 5;

export const COMMANDS = ['strum', 'riff', 'noise', 'item', 'tune', 'bail'];
/** Commands a member can have besides the six: TALK takes BAIL's place in Diego's window, BAJONKA is Lucky's legend. */
export const EXTRA_COMMANDS = ['talk', 'bajonka'];
export const ROSTER_ORDER = ['lucky', 'phoenix', 'brian', 'diego', 'ryan', 'warner', 'sticky', 'shannon'];
/** The words every band has: three by Punk level, three only a script can fire. */
/** What each command gives and what it takes: the line in the message strip while the cursor is on it (two rows at most). */
export const COMMAND_LINES = {
  strum: 'Hit. +2 AMP. Fills PUNK faster than a riff.',
  quiet: 'Hit, quietly. +2 AMP. Fills PUNK faster than a riff.',
  riff: "Spend AMP. A SYNC takes your partner's turn too.",
  terms: 'Put clauses together. Read them out loud.',
  noise: 'Spend Punk levels on a word. The levels leave.',
  item: 'Use something from the bag.',
  tune: 'Take half damage until your next turn. +4 AMP.',
  talk: 'Say something to one of them.',
  bail: 'Leave. It does not always work.',
};
const NOISE_WORDS = ['pop', 'kraaang', 'krathoom', 'doom', 'crack', 'thud'];
// ENCORE (the Lighter): the share of max HP a member stands back up with when the room calls them back.
const ENCORE_PCT = 25;
/** Punk a timed action adds when it lands on the crash (docs/chapters/CH02_DESIGN.md "The beat"). */
export const TOON_ON_CRASH = 6;
/** PRACTICE nodes that are always on (src/data/practice.json `passive`). Every other node teaches a riff. */
/** What the cycle judge hears: the band actions that make a sound. TUNE, ITEM, TALK and BAJONKA are silent. */
export const LOUD_CMDS = ['strum', 'riff', 'sync', 'noise', 'terms'];
export const PASSIVES = ['sidechain', 'lock_in', 'second_opinion', 'sincerity', 'lean_into_it', 'dont_hug_him', 'glued_on', 'rhythm_guitar', 'lands_on_its_feet', 'bakers_dozen', 'boilerplate', 'angry_cat', 'root_fifth', 'low_end', 'its_a_mistake', 'load_bearing', 'luthier', 'stamped'];
/** Rhythm Guitar (Diego, STRAT, tier 2): Lucky's GUITAR riffs while Diego stands. */
export const RHYTHM_GUITAR_MULT = 1.15;
/** PRACTICE, tier 3 (docs/PROGRESSION.md). */
export const TIER3 = {
  boilerplate: { words: 3, share: 0.6 }, // Lucky: a line this long hits every enemy, at this share
  angryCat: 100, rootFifth: 60, // the POW of what answers a hit, and of what follows a riff
  lowEnd: 1.15, loadBearing: 0.5, mistakeToon: 6, cord: 0.5,
};
/** FOUR NOTES: how many there are, and what each is worth to the band's damage, in percent. */
export const NOTES = { count: 4, pct: 5, lines: ['The first one.', 'The second one. It is lower.', 'The third one. It takes its time.', 'The fourth one. It stays.'], done: "That's all there is." };
/** Baker's Dozen (Sticky, WORKSHOP, tier 2): every thirteenth item the band uses is not used up. */
export const BAKERS_DOZEN = 13;
/** Lock In: Phoenix's bonus when their action follows the drummer's. */
export const LOCK_IN_MULT = 1.3;
/** Sidechain (Phoenix, SYNTH, tier 2): percent on the next riff for every hit the drummer lands, and how many count. */
export const SIDECHAIN = { pct: 30, max: 3 };

// ---- Chapter 3 (docs/chapters/CH03_DESIGN.md "Battle additions") -----------------------------------------------
/** Said once a save, the first time the band gets there. */
export const TOON_TIPS = {
  2: 'PUNK 2. Words are objects. They bounce onto the next enemy.',
  3: 'PUNK 3. Once a fight, a hit that would knock you out costs a level instead.',
};
/** The Shush takes this much Punk. */
export const SHUSH_TOON = 25;
/** Letters a word lights, by its Punk level: 4, 6, and all of them. */
const WORD_LOUD = [0, 4, 6, Infinity];
/** DRAGGING: Phoenix is playing heavy. LOW riffs gain a tenth. */
export const DRAGGING_LOW_MULT = 1.1;
/** A miss on a TALK handle raises the bar by this much. */
export const TALK_MISS = 10;
/** After this many misses in a row on one state, the handle that fits is marked. */
export const TALK_MERCY = 2;
/** The tags TALK reaches: the star node reaches what grew, Sincerity adds people. */
// `mood`: a crowd with one feeling (the Line). It is not a person, so it needs no node, and it pays nothing.
const TALK_TAGS = { grew: null, person: 'sincerity', mood: null };
/** The 13-step grid: the five accents of a bar (3 3 3 2 2) and the sound each one prints when it lands. */
export const GRID_ACCENTS = 5;
export const GRID_WORDS = ['clang', 'splat', 'bam', 'whirr', 'crash'];
/** Lean Into It: a missed accent still does this much. */
export const LEAN_MULT = 0.5;
/** DAMPENED: what a hit off Sticky's beat does to something rated for four-four. */
export const DAMPENED_MULT = 0.1;
/** Cracks a target can carry. */
export const MAX_CRACKS = 5;
export const DAMPENED_LINES = {
  hum: 'The glass hums it back. It is rated for four-four.',
  crack: 'It goes in through the crack.',
};
/** BAJONKA's lines. The question is the comic's; the rest are the spec's. */
export const BAJONKA_LINES = {
  call: 'Lucky says her name.',
  mouthed: 'Lucky mouths her name.',
  question: 'Hey... is that a dog?',
  stacked: '{name} is stacked. Like cordwood.',
  served: '{name} has been served. It reads.',
  fixture: 'It is part of the building. The building did not sign.',
  reading: 'It is still on page one.',
  due: 'There is a page to initial.',
  quiet: 'The word does not light. Nobody heard a thing.',
  page: 'One page.',
  hint: 'The lights go out. One of them is gone.',
};

/**
 * True when a riff makes a sound by its own row: it has a frequency or a loudness, and it is not marked silent. The
 * gear does not come into it: a felt pick opens nothing in the contract (CH05_DESIGN.md "The contract, read closely").
 */
export function riffSounds(r) {
  if (!r || r.silent) return false;
  return r.loud !== undefined ? r.loud > 0 : !!r.freq;
}

/** The room's word as the model keeps it, or null on a map with none (the encounter's `"noise": "stage"` covers it). */
function makeNoise(noise, encounter) {
  if (!noise || !noise.word) return null;
  const word = String(noise.word);
  const max = Math.max(1, noise.max | 0 || word.length);
  return {
    word, max, decay: noise.decay ?? 2, counter: noise.counter || null,
    letters: Math.max(0, Math.min(max - 1, noise.letters | 0)),
    /** The letters still lit after a Shush, what fills the screen for one, and the word's inks (engine/Noise.js). */
    reset: Math.max(0, Math.min(max - 1, noise.reset | 0)), text: noise.text || null, colors: noise.colors || null,
    stage: encounter.noise === 'stage', shushes: 0, pending: false,
  };
}

export class BattleModel {
  /**
   * @param {object} o
   * @param {object} [o.encounter] encounters.json entry (enemies, script, noFlee, toonStart, fixedXp, fixedMoney)
   * @param {string} [o.encounterId]
   * @param {object[]} o.party party combatant seeds (setup.js `partySeeds`)
   * @param {(string|{id: string})[]} [o.enemies] enemy ids with optional overrides (defaults to encounter.enemies)
   * @param {{riffs: object, items: object, equipment: object, enemies: object, characters?: object, xpTable?: number[]}} o.data
   * @param {{id: string, qty: number}[]} [o.inventory] consumable snapshot (mutated; see `itemsUsed`)
   * @param {import('./rng.js').Rng} [o.rng]
   * @param {number} [o.meter] starting Punk meter (carryover or encounter.toonStart)
   * @param {object} [o.flags] GameState.flags (scripts read/write it)
   * @param {object} [o.script] hooks { onStart, onRound, onTurnStart, onAction, onToon, onHpBelow, onDefeat, hpBelow: [{who, pct}] }
   * @param {number} [o.money]
   * @param {object} [o.vars] GameState.vars (scripts read/write it: `vars.setOnBeat`)
   * @param {string[]} [o.words] collected NOISE words (GameState.words): riff ids with `collected: true`
   * @param {{word: string, decay?: number, letters?: number, counter?: string}|null} [o.noise] the map's noise meter
   *        (the SHHH word) and the letters it had lit when the fight started
   */
  constructor({ encounter = {}, encounterId = null, party = [], enemies = null, data = {}, inventory = [], rng = makeRng(), meter = null, flags = {}, vars = {}, words = [], script = null, money = 0, difficulty = DEFAULT_DIFFICULTY, noise = null } = {}) {
    this.encounter = encounter;
    /** Options, DIFFICULTY: scales enemy HP and the damage enemies do (difficulty.js). */
    this.difficulty = DIFFICULTIES.includes(difficulty) ? difficulty : DEFAULT_DIFFICULTY;
    this.encounterId = encounterId || encounter.id || null;
    this.data = data;
    this.rng = rng;
    this.flags = flags;
    this.vars = vars || {};
    this.words = [...(words || [])];
    this.script = script || {};
    this.money = money;
    this.moneySpent = 0;
    /** What this battle adds to the save's counters (engine/Stats.js); `applyResults` copies it over. */
    this.stats = { cuesHit: 0, cuesMissed: 0, brainThinks: 0, riffs: {} };
    /** Money a script adds to the win (the Toll Booth's till gives back what Exact Change took). */
    this.bonusMoney = 0;
    /** Items a script adds to the win, by id (the Thought Leader pays in Green Drinks). */
    this.bonusDrops = [];
    /** Timed actions that landed on the crash this battle, and the biggest GUITAR SWING (the number Lucky pockets). */
    this.onBeatCount = 0;
    this.bestSwing = 0;
    this.bestHit = 0;
    /** Party uids that played a RIFF this round (Diego's Nice Phrasing answers them). */
    this.riffedThisRound = new Set();
    /** `uid:riff` for each once-a-round riff played this round (Long Leg). */
    this.usedThisRound = new Set();
    /** This One's Called: the next riff anyone in the band plays costs no AMP. */
    this.freeRiff = false;
    /** A riff that keeps the turn (Long Leg) names its player here; `advance()` hands the turn back. */
    this.extraTurn = null;
    /** COUNT IN: `{ uid, pct }`, who `advance()` hands the next turn to, and what the count is worth. */
    this.countedIn = null;
    /** FOUR NOTES: how many Phoenix has played this fight. Nothing takes one back. */
    this.notes = 0;
    /** DRONE: `{ who, left, amp }` while Phoenix is holding a key down, or null. */
    this.drone = null;
    /** Cordwood: `{ uids: [a, b], until: round }`, two enemies stuck to each other. */
    this.cord = null;
    /** Load-Bearing: the last round the first hit on the band went to Diego. */
    this.loadRound = 0;
    /** Hits waiting for Lucky to answer them (Angry Cat), by the uid of whoever landed them. */
    this.answers = [];
    /** Block the Scene: `{ round, order }`, the band's places for one round. */
    this.blocking = null;
    /** The last combatant to act (Lock In asks whether it was the drummer). */
    this.lastActed = null;
    this.events = [];
    this.warnings = [];
    this.log = [];
    this.round = 0;
    this.order = [];
    this.turnIndex = -1;
    this.current = null;
    this.result = null;
    this.rewards = null;
    this.inputLocked = false;
    this.invincible = false;
    /** A scripted choice waiting for its answer (see `prompt()`); holds `advance()` and the end check. */
    this.pendingPrompt = null;
    this.noFlee = !!encounter.noFlee || encounter.canFlee === false;
    this.bailReason = encounter.bailReason || 'the dog has the contract';
    this.noLose = !!encounter.noLose;
    /** Every riff costs nothing for the whole fight (THE LOT, while the generator runs). A script may turn it off. */
    this.freeRiffs = !!encounter.freeRiffs;
    /** Locks: a command, a riff or a branch grayed for this fight, each with its reason (see `lockFor`). */
    this.locks = (encounter.locks || []).map((l) => ({ ...l }));
    /** `"order": "heavy"` (CH08_DESIGN.md "Slowest first"): the running order is read from the bottom. */
    this.heavy = encounter.order === 'heavy';
    /** Fight-only commands a script puts at the top of a member's window, by uid (`setPart`). */
    this.parts = {};
    /** Two bars on the lip of the stage that a script owns (the Dome's SHIELD and DONENESS), by side. */
    this.stageBars = {};
    // A line under the SETLIST a script owns: `{ text, struck }` (the Dome's next course), or null.
    this.setlistNote = null;
    // The Dome's mercy: the grid's window one step wider and the count over the lamp (BattleScene.gridPress).
    this.gridMercy = false;
    /** X lamps on the judges' table (`setStrikes`), 0 to 3. What lights one is the script's. */
    this.strikes = 0;
    /** `"judge": "cycle"` (CH04_DESIGN.md "The cycle judge"): every loud band action is judged on, clean or off. */
    this.judge = encounter.judge || null;
    /** Damage done this fight, by the uid of whoever did it (CALIBRATED aims at the most). */
    this.dmgBy = {};
    /** A hand of cards in place of the command window (CH05_DESIGN.md "The Audit"; Cards.js), or null. */
    this.cards = encounter.cards ? new CardHand(rng, typeof encounter.cards === 'object' ? encounter.cards : {}) : null;
    /** What was asked this round (a card topic), and the card a script holds back: `{ id, label, ready, reason }`. */
    this.cardTopic = null;
    this.finisher = null;
    /** The room's word (the noise meter), or null. */
    this.noise = makeNoise(noise, encounter);
    /** The embargo (CH05_DESIGN.md E5-8): nobody plays an instrument, says a name out loud, or hears a song. */
    this.quiet = !!(flags && flags.embargo);
    /** The silent bar (Hush.js) in place of the command window, or null. It needs a word to light. */
    this.hush = encounter.hush ? new HushBar(rng, { ...(typeof encounter.hush === 'object' ? encounter.hush : {}), easy: this.difficulty === 'easy' }) : null;
    if (this.hush && !this.noise) this.noise = makeNoise({ word: 'PANOPTICON', decay: 0, colors: 'signal' }, encounter);
    /** Extra AMP every riff costs a member this round, by id (the Library set: Lucky's +0, +1, +2, +3). */
    this.surcharge = {};
    /** What the action being resolved did: hits that landed and hits that missed (scripts read it in onAction). */
    this.actionStats = { hits: 0, misses: 0 };
    this.wipeFired = false;
    this.ambush = !!encounter.ambush;
    /** Script-imposed command whitelist (tutorial round 1); null = everything. @type {string[]|null} */
    this.allowedCommands = null;
    this.hpBelowFired = new Set();
    /** Which side PHYS is thrown downhill by this round ('party' | 'enemy'), or null on a level floor (`setLean`). */
    this.lean = null;
    /** Everything printed over an `unmoved` target's head this fight. */
    this.dealt = 0;
    /** The last command of a fight (`setFinale`): `{ who, id, label, desc, move }`. Nothing else can be chosen. */
    this.finale = null;
    this.toonFired = 0;
    this.itemsUsed = [];
    this.inventory = (inventory || []).map((e) => ({ id: e.id, qty: e.qty }));
    /** Items that work once a fight and have been used in this one (One Drop). */
    this.usedOnce = [];
    this.buzzkillIndex = 0;
    this.meter = Math.max(0, Math.min(F.METER_MAX, meter == null ? (encounter.toonStart || 0) : meter));
    this.meterCap = F.METER_PLAYER_CAP;
    // The setlist: the songs on this gig's paper plate, a round each (engine/Setlist.js). Empty when no plate was written.
    this.songs = setlistOf(this.vars, data, this.encounterId);
    this.song = null;

    /** @type {object[]} */
    this.combatants = [];
    party.forEach((seed, i) => this.combatants.push(this.makePartyCombatant(seed, i)));
    // Enemy entries are ids; `encounter.overrides[i]` (parallel array) and `encounter.scan` tweak them.
    const list = enemies || encounter.enemies || [];
    list.forEach((e, i) => this.combatants.push(this.makeEnemyCombatant(e, i, { scan: encounter.scan, ...((encounter.overrides || [])[i] || {}) })));
    /** TERMS & CONDITIONS (engine/Terms.js): on from the first drone, or in the fight that teaches it. */
    this.terms = termsOn(this.flags) || !!encounter.terms;
    /** Clauses an enemy that `accepts` has heard this fight, and how many words of the fight counted. */
    this.heard = new Set();
    this.clauseWords = 0;
    this.linesShouted = 0;
    if (this.terms) this.openBreath();
    if (this.hush) this.hush.nextWave(this.hushMachines().map((c) => c.uid));
  }

  // ---- construction -------------------------------------------------------------------------

  makePartyCombatant(seed, slot) {
    const status = (seed.status || []).map((s) => (typeof s === 'string' ? { id: statusId(s) || s, turns: (STATUS[statusId(s)] || {}).turns || 3 } : { ...s })).filter((s) => STATUS[s.id]);
    const c = {
      uid: seed.uid || seed.id, id: seed.id, side: 'party', slot,
      name: seed.name || seed.id, level: seed.level || 1, xp: seed.xp || 0,
      hp: seed.hp ?? seed.maxHp, maxHp: seed.maxHp, amp: seed.amp ?? seed.maxAmp, maxAmp: seed.maxAmp,
      atk: seed.atk, def: seed.def, spd: seed.spd, lck: seed.lck || 0,
      equip: { ...(seed.equip || {}) }, freq: seed.freq || 'PHYS', immune: [...(seed.immune || [])],
      riffs: [...(seed.riffs || [])], syncs: [...(seed.syncs || [])], traits: { ...(seed.traits || {}) },
      auto: !!seed.auto, minHp: seed.minHp || 0, controllable: seed.controllable ?? !seed.auto, fixedLevel: !!seed.fixedLevel,
      form: seed.form || null, forms: seed.forms || null, sprite: seed.sprite || null, size: seed.size || 32,
      moodSheets: seed.moodSheets || null, altSheets: seed.altSheets || null, portrait: seed.portrait || null,
      /** A look carried from the field (Lucky magenta into the Library set): the mood holds while they stand. */
      moodLock: seed.moodLock || null,
      status, ko: (seed.hp ?? 1) <= 0 || status.some((s) => s.id === 'KO'), fled: false, offPanel: false,
      acted: false, tuning: false, usedRows: new Set(), hit100: !!seed.hit100, noCrit: !!seed.noCrit,
      /** A stance (setup.js `stanceOf`): its name, the damage it adds, what it closes, and what it does to Punk. */
      quietStrum: seed.quietStrum || null,
      stance: seed.stance || null, dmgPct: seed.dmgPct || 0, locks: [...(seed.locks || [])], halvesToon: !!seed.halvesToon, beige: !!seed.beige,
      /** The pedalboard (engine/Weld.js `chainFx`), worked out for this fight, and the other half of a CYAN toggle. */
      pedals: seed.pedals || null, otherStance: seed.otherStance || null,
      onHit: seed.onHit || null, toonPerAction: seed.toonPerAction || 0, selfOutOfTune: seed.selfOutOfTune || 0,
      present: true, guest: !!seed.guest, autoAi: seed.autoAi || null,
      /** PRACTICE: the nodes owned, the once-a-fight riffs spent, Walking Line's streak, Sustain's echo. */
      nodes: [...(seed.nodes || [])], usedOnce: new Set(), lastRiff: null, rampN: 0, rampUses: {}, echo: null,
      /** Tier 3: the last VOICE riff (Second Verse), turns waited (Fifteen Minutes), and turns owed (Overthink). */
      lastVoice: null, waited: 0, rested: 0, sidechain: 0, thinking: false, encores: 0,
    };
    if (c.ko) { c.hp = 0; c.status = c.status.filter((s) => s.id !== 'KO'); }
    if (c.form && c.forms && c.forms[c.form]) { c.sprite = c.forms[c.form].sheet || c.sprite; c.size = c.forms[c.form].size || c.size; }
    // Glued Sticks (the node): his arms do not know he is dazed, and now neither does he.
    if (c.nodes.includes('glued_on') && !c.immune.includes('DAZED')) c.immune.push('DAZED');
    return c;
  }

  makeEnemyCombatant(entry, slot, extra = {}) {
    const id = typeof entry === 'string' ? entry : entry.id;
    const over = { ...extra, ...(typeof entry === 'string' ? {} : entry) };
    const def = (this.data.enemies || {})[id];
    if (!def) throw new Error(`BattleModel: unknown enemy "${id}"`);
    const stats = { ...(def.stats || {}), ...(over.stats || {}) };
    // A bar in place of HP (the Great Tuber's INSECURITY): nothing does damage, and a hit is an event for the script.
    // `traits.noHealth` (the Tall Guitarist): no HP and no bar. Hits show what they would have done, in gray.
    const noHp = !!def.bar || !!(def.traits && def.traits.noHealth);
    stats.hp = noHp ? 1 : def.traits && def.traits.sameHp ? stats.hp : scaleEnemyHp(stats.hp, this.difficulty);
    const dup = this.combatants.filter((c) => c.side === 'enemy' && c.id === id).length;
    const uid = over.uid || (dup === 0 ? id : `${id}_${dup + 1}`);
    // TALK works on the enemy's bar. An enemy with HP and a `talk` record gets a bar of its own (the Tomato's PRIDE).
    const talk = def.talk ? { ...def.talk, state: 0, misses: 0 } : null;
    const barDef = def.bar || (talk ? { id: talk.bar || 'PRIDE', start: talk.start ?? 100, max: talk.max ?? 100, win: 0, lose: null } : null);
    const bar = barDef ? { id: barDef.id, value: barDef.start ?? 0, max: barDef.max ?? 100, win: barDef.win ?? 0, lose: barDef.lose ?? null, held: 0 } : null;
    return {
      uid, id, side: 'enemy', slot, name: over.name || def.name || id, data: def,
      hp: stats.hp, maxHp: stats.hp, amp: 0, maxAmp: 0,
      atk: stats.atk || 1, def: stats.def || 0, spd: stats.spd || 1, lck: stats.lck || 0,
      xp: over.xp ?? def.xp ?? 0, money: over.money ?? def.money ?? 0, drops: over.drops || def.drops || [],
      weak: def.weak || [], resist: def.resist || [], weakMult: def.weakMult || 1.5,
      size: def.size || 32, sprite: def.battleSprite || def.sprite || id, altSheets: def.altSheets || null,
      ai: over.ai || def.ai || [], skills: def.skills || {}, scan: over.scan || def.scan || '',
      minHp: over.minHp ?? def.minHp ?? 0, immune: [...(def.immune || [])],
      status: [], ko: false, fled: false, offPanel: false, acted: false, tuning: false, usedRows: new Set(),
      auto: false, controllable: false, present: true, traits: { ...(def.traits || {}) },
      /** A boss is served, never stacked. A bar replaces HP or sits beside it. A `talk` record is what TALK reads. */
      boss: !!(over.boss ?? def.boss), noHp, bar, talk,
      /** ARMORED: a hit that is not a crit does half damage. */
      armored: !!(over.armored ?? def.armored),
      /** A telegraphed skill's lock: { target: uid, fire: skill id } between the lock turn and the shot. */
      lock: null, lostLock: false,
      /**
       * Quantized (CH04_DESIGN.md "Quantized, four ahead"): a schedule of skill ids that loops and never slips. `step`
       * counts every turn it has had or lost; `struck` holds the steps BZZZZT crossed out.
       */
      schedule: Array.isArray(over.schedule || def.schedule) ? [...(over.schedule || def.schedule)] : null, step: 0, struck: [],
      /** A move with `reach` that has been announced and not fired: `{ fire, round }` (the button). */
      reach: null,
      /** A turn a script has put ahead of the schedule, shown in red (`{ name }`: THE LYRIC). */
      cut: null,
      /** Cracks Sticky has set in something rated for four-four (`traits.dampened`), five at most. */
      cracks: 0,
      /** What comes off the front of every hit on it (the Claims Adjuster). A script may raise it (`setDeductible`). */
      deductible: (def.traits && def.traits.deductible) | 0,
    };
  }

  // ---- queries --------------------------------------------------------------------------------

  get toonLevel() { return F.toonLevel(this.meter); }
  /** The level a hit is worth: a word lands at the level the band was at when it was paid for. */
  get hitToon() { return this.wordToon ?? this.toonLevel; }
  get ended() { return this.result !== null; }

  find(uid) { return this.combatants.find((c) => c.uid === uid || (c.side === 'party' && c.id === uid)) || null; }
  /** Band members on stage who are down: what a revive (an item or Pit Rule) can stand back up. */
  fallen() { return this.party().filter((c) => c.ko && c.present); }

  isAlive(c) { return !!c && c.present && !c.ko && !c.fled && !c.offPanel && c.hp > 0; }
  living(side) { return this.combatants.filter((c) => (!side || c.side === side) && this.isAlive(c)); }
  /**
   * The living on a side who can be chosen as a target: not HIDING behind the 4x10, not BURROWED, and not off the
   * menu (`traits.offMenu`: Laserstein, whom only BAJONKA's cursor reaches).
   */
  targetable(side) { return this.living(side).filter((c) => !hasFlag(c, 'untargetable') && !(c.traits && c.traits.offMenu)); }
  /** A living party member who is the drummer (the beat lamp is theirs; timed riffs need one). */
  drummer() { return this.living('party').find((c) => c.traits && c.traits.drummer) || null; }
  party() { return this.combatants.filter((c) => c.side === 'party' && c.present); }
  enemies() { return this.combatants.filter((c) => c.side === 'enemy' && c.present); }
  /** True while the PUNK label is beige: Brian is on stage, or somebody is in a stance that has no use for it. */
  toonBeige() { return this.hasBrian() || this.party().some((c) => c.beige || this.equipped(c).some((g) => g.beige)); }
  hasBrian() { return this.combatants.some((c) => c.side === 'party' && c.present && c.traits && c.traits.marketAlignment); }
  warn(msg) { this.warnings.push(msg); }

  /** Effective stats with status modifiers (BRISTLING, SLIMED, BAKED, DEADPAN, BASS …, TEMPO). */
  eff(c) {
    const m = statusMods(c);
    // A standing ATK percent an enemy earns in the fight (the Late Fee's Compound, the Tomato's Bruise).
    const grown = c.atkPct ? (100 + c.atkPct) / 100 : 1;
    return {
      atk: Math.max(1, Math.floor(c.atk * m.atkMult * grown)),
      def: Math.max(0, Math.floor(c.def * m.defMult) + m.defAdd),
      spd: Math.max(0, F.effSpd(c.spd + m.spdAdd, { tempoUp: hasStatus(c, 'TEMPO_UP'), tempoDown: hasStatus(c, 'TEMPO_DOWN') })),
      lck: c.lck,
    };
  }

  /** A move definition for an actor by id: enemy skills, then riffs.json (riffs / syncs / noise / auto). */
  moveFor(actor, id) {
    if (actor.skills && actor.skills[id]) return { id, kind: 'skill', ...actor.skills[id] };
    const r = (this.data.riffs || {})[id];
    return r ? { id, ...r } : null;
  }

  aiRows(actor) {
    if (actor.side === 'enemy') return actor.ai || [];
    if (actor.auto && actor.forms && actor.form && actor.forms[actor.form]) return actor.forms[actor.form].ai || [];
    if (actor.auto && actor.autoAi) return actor.autoAi;
    return [];
  }

  /** Setlist for the HUD: [{ uid, consumed }] in this round's order. */
  getTurnOrder() {
    return this.order.map((uid) => {
      const c = this.find(uid);
      return { uid, consumed: !!(c && (c.acted || !this.isAlive(c))), done: this.order.indexOf(uid) < this.turnIndex };
    });
  }

  /** Known riffs (level-gated) for a party member. */
  knownRiffs(c) {
    const riffs = this.data.riffs || {};
    // A riff with `flag` is learned in the story (GUITAR SWING, in the Riot Solo), not at a level.
    const base = (c.riffs || []).filter((id) => riffs[id] && riffs[id].kind === 'riff' && !riffs[id].node && (riffs[id].level || 1) <= (c.level || 1) && (!riffs[id].flag || !!this.flags[riffs[id].flag]) && (!riffs[id].stance || !!c.otherStance));
    // A riff with `node` is bought on the PRACTICE page: it is known when its member owns that node. One that is
    // marked `talk` (Complex Starch) is listed under TALK, not under RIFF.
    const owned = c.nodes || [];
    const bought = owned.length ? Object.keys(riffs).filter((id) => riffs[id].kind === 'riff' && riffs[id].node && !riffs[id].talk && riffs[id].who === c.id && owned.includes(riffs[id].node)) : [];
    // The band's one cover (engine/Covers.js) is on the list of whoever plays it.
    const cover = c.side === 'party' ? coverFor(this.vars, riffs, c.id) : null;
    return cover ? [...base, ...bought, cover] : [...base, ...bought];
  }

  /** True when a party member owns a PRACTICE node. */
  hasNode(c, id) { return !!(c && c.nodes && c.nodes.includes(id)); }

  // ---- TERMS & CONDITIONS (docs/chapters/CH07_DESIGN.md) ----------------------------------------------------------

  /** Whoever shouts gets their Breath, full. A guest or a stand-in without the trait gets none. */
  openBreath() {
    for (const c of this.party()) {
      if (c.id !== 'lucky' || c.maxBreath) continue;
      c.maxBreath = maxBreath(c.nodes, this.data.riffs);
      c.breath = c.maxBreath;
    }
  }

  /** True for a member who shouts clauses. */
  hasTerms(c) { return !!(this.terms && c && c.maxBreath); }
  /** True while a member who shouts has nothing in the INSTRUMENT slot: TERMS is where RIFF was. */
  noGuitar(c) { return this.hasTerms(c) && !c.equip.instrument; }
  /** Voice riffs run on Breath once there is any. */
  usesBreath(c, r) { return !!(r && r.branch === 'voice' && this.hasTerms(c)); }
  /** What a riff is paid from, and what is in it: `{ have, unit }`. */
  poolFor(c, r) { return this.usesBreath(c, r) ? { have: c.breath, unit: 'Breath' } : { have: c.amp, unit: 'AMP' }; }
  /** A riff with no instrument to play it on: anything of Lucky's that is not SLIME or VOICE. */
  needsGuitar(c, r) { return this.noGuitar(c) && r.kind === 'riff' && !['slime', 'voice'].includes(r.branch); }

  changeBreath(c, delta) {
    if (!c || !c.maxBreath) return 0;
    const before = c.breath;
    c.breath = Math.max(0, Math.min(c.maxBreath, before + Math.trunc(delta)));
    if (c.breath !== before) this.emit({ type: 'breath', who: c.uid, value: c.breath, max: c.maxBreath, delta: c.breath - before });
    return c.breath - before;
  }

  /** True while anybody in the audience accepts what it has heard before (the salvage swarm). */
  accepting() { return this.living('enemy').some((e) => e.traits && e.traits.accepts); }

  /** The bank as the panel lists it: each clause with its numbers, and why it cannot go on this line (or null). */
  termsMenu(uid, picked = []) {
    const c = this.find(uid);
    const max = lineMax(this.flags);
    const line = lineOf(picked.map((id) => clauseOf(this.data, id)).filter(Boolean), this.stampedOf(picked));
    const rows = bankOf(this.vars, this.data).map((cl) => {
      let reason = this.lockFor(c, { cmd: 'riff' });
      if (reason) { /* a lock says why */ }
      else if (hasStatus(c, 'DEAF')) reason = 'DEAF';
      else if (picked.includes(cl.id)) reason = 'Already said.';
      else if (picked.length >= max) reason = `${max === 3 ? 'Three' : 'Two'} to a line.`;
      else if (line.breath + cl.breath > (c.breath || 0)) reason = `needs ${line.breath + cl.breath} Breath`;
      return { ...cl, kind: 'clause', label: cl.text, cost: cl.breath, accepted: this.accepting() && this.heard.has(cl.id), disabled: !!reason, reason };
    });
    return { rows, line, max, breath: c.breath || 0, maxBreath: c.maxBreath || 0 };
  }

  /** The clauses of a line that would count for nothing in this fight. */
  stampedOf(ids) { return this.accepting() ? ids.filter((id) => this.heard.has(id)) : []; }

  /**
   * SHOUT: a line of clauses at one enemy. It is NOISE, its POW is its words, and the block it makes stays on the stage
   * (the scene keeps it). What the swarm has heard before is stamped, and a line that is all stamps is worth nothing.
   */
  doTerms(actor, a) {
    if (!this.hasTerms(actor)) { this.warn(`terms: ${actor.uid} has no Breath`); return false; }
    if (hasStatus(actor, 'DEAF')) { this.text(`${actor.name} can't hear it.`); return false; }
    const ids = [...new Set([].concat(a.clauses || []))];
    const owned = bankOf(this.vars, this.data).map((c) => c.id);
    if (!ids.length || ids.length > lineMax(this.flags) || !ids.every((id) => owned.includes(id))) { this.warn(`terms: not a line [${ids}]`); return false; }
    const stamped = this.stampedOf(ids);
    const line = lineOf(ids.map((id) => clauseOf(this.data, id)), stamped);
    if (line.breath > actor.breath) { this.text('Not enough Breath.'); return false; }
    const targets = this.resolveSingle(actor, a.target, 'enemy');
    if (!targets.length) return false;
    const target = targets[0];
    if (this.accepting()) for (const id of ids) this.heard.add(id);
    this.changeBreath(actor, -line.breath);
    this.linesShouted += 1;
    this.clauseWords += line.words;
    this.emit({ type: 'anim', who: actor.uid, key: 'shout' });
    this.text(`${actor.name}: ${line.text}!`);
    this.emit({ type: 'clause', who: actor.uid, target: target.uid, ids, texts: line.clauses.map((c) => c.text), text: line.text, stamped, words: line.words });
    for (const id of stamped) this.emit({ type: 'accepted', id, text: clauseOf(this.data, id).text });
    if (line.words) this.fx(actor, 'cmd', 'terms', [target]);
    this.riffedThisRound.add(actor.uid);
    if (line.words) {
      const kicks = line.live.map((c) => c.kicker).filter(Boolean);
      // Boilerplate: a line of three words or more is for everybody, at three fifths. One enemy left gets all of it.
      const crowd = this.targetable('enemy');
      const all = this.hasNode(actor, 'boilerplate') && line.words >= TIER3.boilerplate.words && crowd.length > 1;
      const hit = this.voiced(actor, () => this.applyMove(actor, {
        id: 'terms', name: 'TERMS', kind: 'riff', branch: 'voice', freq: 'NOISE', pow: all ? Math.floor(line.pow * TIER3.boilerplate.share) : line.pow, target: 'enemy',
        ignoreDef: kicks.some((k) => k.ignoreDef),
      }, all ? [target, ...crowd.filter((e) => e !== target)] : [target], 'riff'));
      if (hit.hits > 0) for (const k of kicks) this.kick(actor, target, k);
      this.addToon(F.TOON_FILL.riff, 'riff');
    }
    this.hook('onClause', actor, line, stamped);
    return true;
  }

  /** What a long memory is worth: the small thing a clause does besides hitting. */
  kick(actor, target, k) {
    if (k.toon) this.addToon(k.toon, 'riff');
    if (!this.isAlive(target)) return;
    if (k.status && this.rng.chance(k.status.chance ?? 100)) this.inflict(target, k.status.id, k.status.turns);
    if (k.toBottom) this.toBottom(target);
    if (k.removeBuff) {
      const b = buffs(target)[0];
      if (b) { removeStatus(target, b); this.emit({ type: 'status', target: target.uid, status: b, on: false }); }
    }
  }

  /** Run something on Breath: with no instrument in the way each VOICE node adds to ATK. */
  voiced(actor, fn) {
    const add = this.noGuitar(actor) ? VOICE_ATK * voiceNodes(actor.nodes, this.data.riffs) : 0;
    actor.atk += add;
    try { return fn(); } finally { actor.atk -= add; }
  }

  /** Second Verse: the last VOICE riff this member sang, at half its cost and under its own name. The row itself until then. */
  verse(c, r) {
    if (!r || !r.again) return r;
    const last = c.lastVoice ? this.moveFor(c, c.lastVoice) : null;
    return last ? { ...last, name: `${last.name}, again`, amp: Math.ceil((last.amp || 0) / 2), again: true } : r;
  }

  /** True while a member's BASS riffs play on something that is not a bass. */
  transposed(c) { return this.equipped(c).some((g) => g.transposed); }

  /** What a riff costs this member right now (This One's Called makes the next one free; a surcharge adds to it). */
  riffCost(c, r) { return (this.freeRiff || this.freeRiffs) && c.side === 'party' ? 0 : (r.amp || 0) + (c.side === 'party' ? (this.surcharge[c.id] || 0) : 0); }

  /**
   * Why a command, a riff or a branch is closed to this member right now, or null (docs/chapters/CH03_DESIGN.md
   * "Locked commands, with the reason"). A lock comes from the encounter (`"locks"`), from a status (SHUSHED) or
   * from something worn. `{ cmd }` asks about a command; `{ riff }` about one riff, its branch, and Syncs.
   */
  lockFor(c, { cmd = null, riff = null } = {}) {
    if (!c || c.side !== 'party') return null;
    const r = riff ? (this.data.riffs || {})[riff] : null;
    const hit = (l) => {
      if (l.who && l.who !== c.id) return false;
      // A riff is closed by its own lock, by its branch's, by a lock on RIFF itself, and a Sync by a lock on Syncs.
      // `freq: true` closes everything that makes a sound: each riff and Sync with a frequency (SMALL PLATES).
      // `sound: true` reads the riff's own row closer: one marked silent stays open (the contract, once it is read).
      if (r) return (!!l.riff && l.riff === riff) || (!!l.branch && l.branch === r.branch) || l.cmd === 'riff' || (l.cmd === 'sync' && r.kind === 'sync' && !r.clause) || (l.freq === true && !!r.freq) || (l.sound === true && riffSounds(r));
      return !!cmd && l.cmd === cmd;
    };
    for (const l of this.locks) if (hit(l)) return l.reason || 'Not now.';
    for (const l of c.locks || []) if (hit(l)) return l.reason || 'Not now.'; // a stance (CYAN)
    for (const st of c.status || []) for (const l of (STATUS[st.id] && STATUS[st.id].locks) || []) if (hit(l)) return l.reason || STATUS[st.id].name;
    for (const g of this.equipped(c)) for (const l of g.locks || []) if (hit(l)) return l.reason || 'Not now.';
    return null;
  }

  // ---- TALK (docs/chapters/CH03_DESIGN.md "TALK") -------------------------------------------------------------

  /** True when this member has TALK: the trait names the flag the story sets (Diego, from CS3-11). */
  hasTalk(c) { return !!(c && c.side === 'party' && c.traits && c.traits.talk && this.flags[c.traits.talk]); }

  /** What a talkable enemy is saying right now: its state record. */
  talkState(t) {
    const states = (t && t.talk && t.talk.states) || [];
    return states.length ? states[t.talk.state % states.length] : null;
  }

  /** Why this member cannot talk to this enemy, or null. */
  talkReason(c, t) {
    if (!t || !t.talk || !this.talkState(t)) return 'It did not grow, man.';
    const tag = t.talk.tag || 'grew';
    if (!(tag in TALK_TAGS)) return 'It did not grow, man.';
    if (TALK_TAGS[tag] && !this.hasNode(c, TALK_TAGS[tag])) return 'People are harder, man.';
    return null;
  }

  /** Why Complex Starch cannot be played on this enemy, or null: an ordinary enemy below half HP hears it. */
  starchReason(c, t) {
    const r = (this.data.riffs || {}).complex_starch;
    if (!r || !this.hasNode(c, r.node)) return 'not learned';
    if (!t || t.noHp || t.boss || (t.traits && t.traits.fixture) || t.hp * 2 >= t.maxHp) return 'It is not ready to hear that, man.';
    const cost = this.riffCost(c, r);
    if (c.amp < cost) return `needs ${cost} AMP`;
    return null;
  }

  /**
   * The TALK list for one target: the handles of what it is saying (one fits), the finishing handle when its bar is
   * low enough, and Complex Starch under a rule when Diego owns it. `desc` is what Diego would say.
   */
  talkMenu(uid, targetUid) {
    const c = this.find(uid);
    const t = this.find(targetUid);
    const out = [];
    if (t && !this.talkReason(c, t)) {
      const st = this.talkState(t);
      const mercy = t.talk.misses >= TALK_MERCY || this.difficulty === 'easy';
      const fin = t.talk.finish;
      if (fin && t.bar && t.bar.value <= fin.at) out.push({ id: fin.id, kind: 'talk', label: fin.label, desc: fin.line, mark: true, fit: true, disabled: false });
      for (const h of st.handles || []) out.push({ id: h.id, kind: 'talk', label: h.label, desc: h.line || '', mark: mercy && !!h.fit, disabled: false });
    }
    const starch = (this.data.riffs || {}).complex_starch;
    if (starch && this.hasNode(c, starch.node)) {
      const why = this.starchReason(c, t);
      if (out.length) out.push({ divider: true, label: '' });
      out.push({ id: 'complex_starch', kind: 'starch', label: starch.name, cost: this.riffCost(c, starch), disabled: !!why, reason: why, desc: starch.desc || '' });
    }
    return out;
  }

  // ---- BAJONKA (docs/chapters/CH03_DESIGN.md "BAJONKA") ------------------------------------------------------

  /**
   * Lucky's legend. null when there is none on this member's window (nobody else has it; an encounter with
   * `"bajonka": false` does not draw it); else `{ ready, reason }`, gray with its reason while a page is due or the
   * fight locks her.
   */
  bajonkaState(c) {
    if (!c || c.side !== 'party' || c.id !== 'lucky' || !this.flags.bajonkaSummon || this.encounter.bajonka === false) return null;
    const lock = this.lockFor(c, { cmd: 'bajonka' });
    if (lock) return { ready: false, reason: lock };
    if (this.flags.bajonkaPageDue) return { ready: false, reason: BAJONKA_LINES.due };
    return { ready: true, reason: null };
  }

  /** What BAJONKA does to a target: `{ fate: 'stack' | 'serve' }`, or `{ gray: reason }` for what she does not touch. */
  bajonkaFate(t) {
    if (!t || t.side !== 'enemy') return { gray: BAJONKA_LINES.fixture };
    if (t.traits && t.traits.fixture) return { gray: BAJONKA_LINES.fixture };
    if (hasStatus(t, 'READING')) return { gray: BAJONKA_LINES.reading };
    const last = this.living('enemy').length <= 1;
    return { fate: (t.size || 32) > 32 || t.boss || last ? 'serve' : 'stack' };
  }

  /** Why a once-a-round or once-a-fight riff cannot be played again yet, or null. */
  onceReason(c, r) {
    if (r.once === 'fight' && c.usedOnce && c.usedOnce.has(r.id || r.name)) return 'once a fight';
    if (r.once === 'round' && this.usedThisRound.has(`${c.uid}:${r.id || r.name}`)) return 'once a round';
    return null;
  }

  /** Command window entries with disabled reasons. */
  commands(uid) {
    const c = this.find(uid);
    if (this.finale) return [{ id: 'finale', label: this.finale.label, disabled: false, desc: this.finale.desc || '' }];
    if (this.cards) return [{ id: 'cards', label: 'CARDS', disabled: false }];
    if (this.hush) {
      if (this.hush.phase !== 'bar') return [{ id: 'still', label: 'STILL', disabled: false }];
      const lit = this.noise ? this.noise.letters : 0;
      return [
        { id: 'hush', label: 'HUSH', disabled: false, desc: 'The next bar.' },
        { id: 'listen', label: 'LISTEN', disabled: lit === 0, reason: 'It is quiet.', desc: `${HUSH.listen} letters go out. One of them twitches.` },
      ];
    }
    const deaf = hasStatus(c, 'DEAF');
    const items = this.usableItems();
    const list = [
      { id: 'strum', label: this.quiet && c.quietStrum ? c.quietStrum.label : 'STRUM', desc: this.quiet && c.quietStrum ? COMMAND_LINES.quiet : COMMAND_LINES.strum, disabled: this.targetable('enemy').length === 0, reason: 'Nothing to hit.' },
      this.noGuitar(c) ? { id: 'riff', label: 'TERMS', panel: 'terms', desc: COMMAND_LINES.terms, disabled: deaf, reason: 'DEAF' } : { id: 'riff', label: 'RIFF', desc: COMMAND_LINES.riff, disabled: deaf || this.knownRiffs(c).length + this.syncMenu(uid).length === 0, reason: deaf ? 'DEAF' : 'no riffs yet' },
      { id: 'noise', label: 'NOISE', desc: COMMAND_LINES.noise, disabled: !!c.traits.noNoise || deaf || this.toonLevel < 1, reason: c.traits.noNoise || (deaf ? 'DEAF' : 'needs Punk 1') },
      { id: 'item', label: 'ITEM', desc: COMMAND_LINES.item, disabled: items.length === 0, reason: 'no items' },
      { id: 'tune', label: 'TUNE', desc: COMMAND_LINES.tune, disabled: false },
      // Diego does not walk out of a conversation: once he has TALK it takes BAIL's place in his window.
      this.hasTalk(c)
        ? { id: 'talk', label: 'TALK', desc: COMMAND_LINES.talk, disabled: this.targetable('enemy').length === 0, reason: 'Nobody to talk to.' }
        : { id: 'bail', label: 'BAIL', desc: COMMAND_LINES.bail, disabled: this.noFlee, reason: this.bailReason },
    ];
    // The part this fight wants from them, first in the window.
    const part = this.parts[c.uid];
    if (part) list.unshift({ id: 'part', label: part.label, desc: part.desc || '', part: part.id, glow: !!part.glow, tempt: !!part.tempt, disabled: !!part.disabled, reason: part.reason || '' });
    // A lock says why, and its reason wins over an ordinary one ("no items").
    for (const e of list) { const why = this.lockFor(c, { cmd: e.id }); if (why) { e.disabled = true; e.reason = why; } }
    // BAJONKA is a seventh entry, drawn as a legend on the edge of Lucky's window and opened with cancel.
    const dog = this.bajonkaState(c);
    if (dog) list.push({ id: 'bajonka', label: 'BAJONKA', legend: true, disabled: !dog.ready, reason: dog.reason });
    if (this.allowedCommands) {
      for (const e of list) if (!this.allowedCommands.includes(e.id) && !e.disabled) { e.disabled = true; e.reason = 'Not yet.'; }
    }
    return list;
  }

  /** The card panel: the hand with what each card is worth now, and why each button is shut (or null). */
  cardMenu(picked = []) {
    const h = this.cards;
    if (!h) return null;
    const only = !!(this.finisher && this.finisher.ready);
    return {
      cards: h.hand.map((c) => ({ ...c, heard: h.heard.has(c.id), worth: h.weightOf(c), fits: !!c.topic && c.topic === this.cardTopic })),
      said: h.read(picked, this.cardTopic),
      say: only ? 'There is only one thing left to say.' : h.sayReason(picked),
      circle: only ? 'There is only one thing left to say.' : h.circleReason(picked),
      finisher: this.finisher ? { ...this.finisher } : null,
    };
  }

  /** CIRCLE BACK: free, once a round, and the turn goes on. True when it happened. */
  circleBack(ids) {
    if (!this.cards || (this.finisher && this.finisher.ready)) return false;
    const ok = this.cards.circleBack(ids);
    if (ok) this.log.push({ round: this.round, circleBack: [...ids] });
    return ok;
  }

  /** Say the cards (`cards`: ids), or play the one the script held back (`finisher: true`). The script decides what it does. */
  doCards(actor, a) {
    if (!this.cards) return false;
    if (this.finisher && this.finisher.ready) {
      if (!a.finisher) { this.text('There is only one thing left to say.'); return false; }
      this.emit({ type: 'cards', who: actor.uid, finisher: this.finisher.label, cards: [], sentence: true, match: false });
      this.hook('onFinisher', actor);
      return true;
    }
    if (a.finisher) { this.text((this.finisher && this.finisher.reason) || 'Not yet.'); return false; }
    const why = this.cards.sayReason(a.cards || []);
    if (why) { this.text(why); return false; }
    const said = this.cards.play(a.cards, this.cardTopic);
    this.emit({ type: 'anim', who: actor.uid, key: 'riff' });
    this.emit({ type: 'cards', who: actor.uid, cards: said.cards.map((c) => ({ id: c.id, part: c.part, text: c.text })), sentence: said.sentence, match: said.match, heard: said.heard, value: said.value });
    this.hook('onCards', actor, said);
    return true;
  }

  // ---- the silent bar (docs/chapters/CH05_DESIGN.md "THE OSMIUM DOZEN"; Hush.js) --------------------------------

  /** The machines on the floor, in order. */
  hushMachines() { return this.enemies().filter((c) => c.traits && c.traits.machine); }

  /**
   * One accent, answered: the scene calls this as the bar plays, with the hand pressed in time or null. Its events are
   * drained and drawn while the bar goes on. `act({ cmd: 'hush', hands: [...] })` answers whatever is left.
   */
  hushPress(i, dir) {
    const h = this.hush;
    if (!h || h.phase !== 'bar' || this.ended) return null;
    const r = h.press(i, dir);
    if (!r) return null;
    this.emit({ type: 'hush', kind: r.hit ? 'hit' : 'miss', who: r.uid, dir: r.dir, down: r.down, i });
    if (r.letter) this.addNoise(r.letter, 'machine');
    return r;
  }

  /** What is left of the bar, and what the bar was worth. */
  doHush(actor, a) {
    const h = this.hush;
    if (!h || h.phase !== 'bar') return false;
    const hands = a.hands || [];
    for (let i = 0; i < h.prompts.length && !this.ended; i++) this.hushPress(i, hands[i] || null);
    if (this.ended) return true;
    const r = h.endBar();
    if (r.clean) this.addNoise(-HUSH.clean, 'clean');
    this.emit({ type: 'hush', kind: 'bar', clean: r.clean, last: r.last });
    if (r.last) this.hook('onHushLast');
    else if (r.waveDone) {
      h.nextWave(h.machines.map((m) => m.uid));
      this.emit({ type: 'hush', kind: 'wave', n: h.wave });
      this.hook('onHushWave', h.wave);
    }
    return true;
  }

  doListen(actor) {
    const h = this.hush;
    if (!h || h.phase !== 'bar' || !this.noise || this.noise.letters === 0) return false;
    this.addNoise(-HUSH.listen, 'listen');
    this.emit({ type: 'hush', kind: 'listen', who: h.listen(), by: actor.uid });
    return true;
  }

  /** The last of it: a letter goes out by itself, or a press lights one. True while something is still lit. */
  hushStill(press = false) {
    if (!this.hush || this.hush.phase !== 'still' || this.ended) return false;
    this.addNoise(press ? 1 : -1, press ? 'moved' : 'still');
    return !this.ended && this.noise.letters > 0;
  }

  doStill(actor, a) {
    const h = this.hush;
    if (!h || h.phase !== 'still') return false;
    for (let i = 0; i < (a.presses || 0) && !this.ended; i++) this.hushStill(true);
    if (this.ended) return true;
    this.addNoise(-this.noise.letters, 'still');
    h.phase = 'done';
    this.finish('win');
    return true;
  }

  /** Scripts restrict the command window (tutorial round 1); pass null to lift it. */
  allowCommands(ids) {
    this.allowedCommands = ids ? [...ids] : null;
  }

  /** RIFF submenu: single riffs. */
  riffMenu(uid) {
    const c = this.find(uid);
    const deaf = hasStatus(c, 'DEAF');
    return this.knownRiffs(c).map((id) => {
      const own = { id, ...this.data.riffs[id] };
      const r = this.verse(c, own);
      if (r.stance) r.name = c.stance === r.stance ? `${r.name}: ON` : `${r.name}: OFF`;
      const cost = this.riffCost(c, r);
      let reason = this.lockFor(c, { riff: id });
      if (reason) { /* a lock says why */ }
      else if (this.needsGuitar(c, r)) reason = 'No guitar.';
      else if (own.again && !c.lastVoice) reason = 'There was no first one.';
      else if (r.note && this.notes >= NOTES.count) reason = NOTES.done;
      else if (r.hold && c.waited >= r.hold.length - 1) reason = 'That is as long as it goes.';
      else if (r.cord && this.ordinary().length < 2) reason = 'It takes two.';
      else if (deaf) reason = 'DEAF';
      else if (this.onceReason(c, r)) reason = this.onceReason(c, r);
      else if (r.inStance && c.stance !== r.inStance) reason = 'Only on Cyan.';
      else if (r.ordinary && !this.ordinary().length) reason = 'Nobody it works on.';
      else if (r.notSelf && this.living('party').length < 2) reason = 'nobody to reach';
      else if (r.notSlime && !this.living('party').some((m) => m !== c && !this.isSlime(m))) reason = 'Everyone is slime.';
      else if (r.target === 'fallen' && !this.fallen().length) reason = 'nobody is down';
      else if (this.poolFor(c, r).have < cost) reason = `needs ${cost} ${this.poolFor(c, r).unit}`;
      else if (r.money && this.money - this.moneySpent < r.money) reason = `needs $${r.money}`;
      else if (r.timed && !this.drummer()) reason = 'needs a drummer';
      else if ((r.target || 'enemy') === 'enemy' && r.pow && this.targetable('enemy').length === 0) reason = 'Nothing to hit.';
      const desc = r.note ? `${NOTES.count - this.notes} left. ${r.desc}` : own.again ? own.desc : r.branch === 'bass' && this.transposed(c) ? `(transposed) ${r.desc}` : r.desc || '';
      return { id, kind: 'riff', label: own.again ? own.name : r.name, cost, ...(this.usesBreath(c, r) ? { right: `${cost} BR`, breath: true } : {}), disabled: !!reason, reason, desc, target: r.target || 'enemy', timed: !!r.timed, slow: !!r.slow, late: !!r.late, grid: !!r.grid, perDollar: r.perDollar || null, swapOrder: !!r.swapOrder, blockOrder: !!r.blockOrder, countIn: !!r.countIn };
    });
  }

  /** Enemies Cordwood can tie: anything that is not a boss and not furniture. */
  ordinary() { return this.targetable('enemy').filter((e) => !e.boss && !e.noHp && !(e.traits && e.traits.fixture)); }

  // ---- slime and Syncs (docs/chapters/CH03_DESIGN.md "SPLATTER, COATED and four Syncs") --------------------------

  /** Only slime can Sync. Lucky and Phoenix are slime; anyone else counts while COATED, or under the sticker. */
  isSlime(c) {
    return !!(c && ((c.traits && c.traits.slime) || hasStatus(c, 'COATED') || this.equipped(c).some((g) => g.coated)));
  }

  /** A member's `noSync` line, unless the story has lifted it (`noSyncUntil` names the flag: Diego, at the curtain). */
  noSyncReason(c) {
    const t = (c && c.traits) || {};
    if (!t.noSync) return null;
    return t.noSyncUntil && this.flags[t.noSyncUntil] ? null : t.noSync;
  }

  /** True when a member owns their part of a Sync: the riff is known, or the node is owned (Lock In is passive). */
  ownsPart(c, part) {
    return !!(c && part && (this.knownRiffs(c).includes(part) || this.hasNode(c, part)));
  }

  /**
   * Why a Sync cannot be played by this member right now, or null; `{ hidden: true }` when it is not listed at all.
   * A Sync with `parts` is listed only when both partners own their part, and is gray while either is dry.
   */
  syncReason(c, s, id) {
    const partnerId = (s.sync || s.pair || []).find((p) => p !== c.id);
    const partner = this.find(partnerId);
    const pname = partner ? partner.name : (this.data.characters && this.data.characters[partnerId] ? this.data.characters[partnerId].name : partnerId);
    if (s.parts && (!this.ownsPart(c, s.parts[c.id]) || !partner || !partner.present || !this.ownsPart(partner, s.parts[partnerId]))) return { hidden: true };
    const dry = s.parts ? [c, partner].find((m) => m && !this.isSlime(m)) : null;
    if (s.clause && (!this.terms || !this.flags.ch07_cyanToggle || !this.finePrint())) return { hidden: true };
    const suit = s.clause ? [c, partner].find((m) => m && m.otherStance !== undefined && m.id !== 'lucky') : null;
    let reason = this.lockFor(c, { riff: id });
    if (reason) { /* a lock says why */ }
    else if (this.onceReason(c, { ...s, id })) reason = this.onceReason(c, { ...s, id });
    else if (this.noSyncReason(c)) reason = this.noSyncReason(c);
    else if (!partner || !partner.present) reason = `needs ${pname}`;
    else if (!this.isAlive(partner)) reason = `${pname} is down`;
    else if (this.noSyncReason(partner)) reason = this.noSyncReason(partner);
    else if (hasFlag(partner, 'keepsTurn')) reason = `${pname} is listening.`;
    else if (s.clause && (!suit || suit.stance !== 'cyan')) reason = `${suit ? suit.name : pname} has to read it.`;
    else if (!s.clause && (partner.locks || []).some((l) => l.cmd === 'sync' || l.riff === id)) reason = partner.locks.find((l) => l.cmd === 'sync' || l.riff === id).reason; // their stance refuses it too
    else if (dry) reason = `${dry.name} is dry.`;
    else if ((c.level || 1) < (s.level || 1) || (partner.level || 1) < (s.level || 1)) reason = `both need L${s.level}`;
    else if (hasStatus(c, 'DEAF') || hasStatus(partner, 'DEAF')) reason = 'DEAF';
    else if (partner.acted) reason = `${pname} already played`;
    else if (c.amp < (s.amp || 0) || partner.amp < (s.amp || 0)) reason = `needs ${s.amp} AMP`;
    return { reason, partnerId };
  }

  /** Fine Print's clause: the longest one in the bank, or null. Nobody has to pick it. Phoenix has read all of it. */
  finePrint() {
    return bankOf(this.vars, this.data).reduce((best, c) => (!best || c.words > best.words ? c : best), null);
  }

  /** RIFF submenu: SYNC entries (below the divider), grayed with reasons. */
  syncMenu(uid) {
    const c = this.find(uid);
    const riffs = this.data.riffs || {};
    const out = [];
    for (const id of c.syncs || []) {
      const s = riffs[id];
      if (!s || s.kind !== 'sync' || s.aiOnly) continue;
      const r = this.syncReason(c, s, id);
      if (r.hidden) continue;
      out.push({ id, kind: 'sync', label: s.name, cost: s.amp || 0, disabled: !!r.reason, reason: r.reason, desc: s.desc || '', partner: r.partnerId, target: s.target || 'allEnemies', grid: !!s.grid });
    }
    return out;
  }

  /** NOISE submenu: the SFX words. */
  noiseMenu(uid) {
    const c = this.find(uid);
    const riffs = this.data.riffs || {};
    const lvl = this.toonLevel;
    // Collected words (SQUELCH, from the landing) sit with the Punk-level words, in level order, ahead of the scripted three.
    const extra = this.words.filter((w) => riffs[w] && riffs[w].kind === 'noise' && !NOISE_WORDS.includes(w));
    const order = [...NOISE_WORDS.filter((w) => riffs[w] && !riffs[w].scripted), ...extra]
      .sort((a, b) => (riffs[a].level - riffs[b].level))
      .concat(NOISE_WORDS.filter((w) => riffs[w] && riffs[w].scripted));
    return order.map((w) => {
      const n = riffs[w];
      let reason = null;
      if (n.scripted) reason = '???';
      else if (this.lockFor(c, { cmd: 'noise' })) reason = this.lockFor(c, { cmd: 'noise' });
      else if (c.traits.noNoise) reason = c.traits.noNoise;
      else if (hasStatus(c, 'DEAF')) reason = 'DEAF';
      else if (lvl < n.level) reason = `needs Punk ${n.level}`;
      else if (n.cancel && !this.living('enemy').some((e) => this.announced(e))) reason = 'Nothing to cancel.';
      return { id: w, kind: 'noise', label: n.name, cost: n.toonCost ?? n.cost ?? n.level * 25, level: n.level, disabled: !!reason, reason, desc: n.desc || '', target: n.target || 'enemy' };
    });
  }

  /** ITEM submenu: consumables in the battle inventory snapshot. */
  usableItems() {
    const items = this.data.items || {};
    // A thing for the map only (RECESS) is not in the list. A thing that works once a fight (One Drop) is gray after.
    return this.inventory.filter((e) => e.qty > 0 && items[e.id] && (items[e.id].type || 'consumable') === 'consumable' && items[e.id].effect && !items[e.id].mapOnly)
      .map((e) => {
        const spent = !!items[e.id].oncePerFight && this.usedOnce.includes(e.id);
        return { id: e.id, kind: 'item', label: items[e.id].name, qty: e.qty, desc: items[e.id].desc || '', disabled: spent || this.itemTargets(e.id).length === 0, reason: spent ? (items[e.id].onceLine || 'Once a fight.') : 'no one to use it on', effect: items[e.id].effect };
      });
  }

  itemTargets(itemId) {
    const it = (this.data.items || {})[itemId];
    if (!it || !it.effect) return [];
    // A paper that sends one kind of enemy away (the Transfer): it is used on them, and only on them.
    if (it.effect.dismiss) return this.targetable('enemy').filter((e) => it.effect.dismiss.includes(e.id));
    if (it.effect.revive) return this.fallen();
    if (it.effect.hush) return this.noise && this.noise.letters > 0 ? this.living('party') : [];
    if (it.effect.ampAll || it.effect.statusAll || it.effect.hpPctAll) return this.living('party');
    return this.living('party');
  }

  /** Valid targets for a chosen command/entry (uids) and the targeting mode. */
  targetsFor(uid, cmd, entryId = null) {
    const c = this.find(uid);
    if (cmd === 'strum' || cmd === 'terms') return { mode: 'enemy', targets: this.targetable('enemy').map((e) => e.uid) };
    if (cmd === 'tune' || cmd === 'bail') return { mode: 'none', targets: [] };
    if (cmd === 'talk') {
      // Every enemy is on the cursor. One Diego cannot reach is gray, with the line that says why, unless Complex
      // Starch gives him something to say to it anyway.
      const all = this.targetable('enemy');
      const starch = this.hasNode(c, ((this.data.riffs || {}).complex_starch || {}).node);
      const gray = {};
      for (const e of all) { const why = this.talkReason(c, e); if (why && !starch) gray[e.uid] = why; }
      return { mode: 'enemy', targets: all.map((e) => e.uid), gray };
    }
    if (cmd === 'bajonka') {
      // Her cursor skips nothing: a fixture or a reader is gray with its reason, and the name plate says which. It is
      // the only cursor that reaches someone off the menu (Laserstein).
      const all = this.living('enemy').filter((e) => !hasFlag(e, 'untargetable'));
      const gray = {}; const tags = {};
      for (const e of all) { const f = this.bajonkaFate(e); if (f.gray) gray[e.uid] = f.gray; else tags[e.uid] = f.fate === 'stack' ? 'STACK' : 'SERVE'; }
      return { mode: 'enemy', targets: all.map((e) => e.uid), gray, tags };
    }
    if (cmd === 'item') {
      const it = (this.data.items || {})[entryId];
      const mode = it && it.effect && it.effect.dismiss ? 'enemy' : it && it.effect && (it.effect.ampAll || it.effect.statusAll || it.effect.hpPctAll || it.effect.hush) ? 'party' : 'ally';
      return { mode, targets: this.itemTargets(entryId).map((t) => t.uid) };
    }
    const move = this.verse(c, this.moveFor(c, entryId));
    if (!move) return { mode: 'none', targets: [] };
    if (move.cord || move.ordinary) return { mode: 'enemy', targets: this.ordinary().map((e) => e.uid) };
    const mode = move.target || 'enemy';
    if (mode === 'enemy') return { mode, targets: this.targetable('enemy').map((e) => e.uid) };
    if (mode === 'allEnemies' || mode === 'all') return { mode: 'allEnemies', targets: this.targetable('enemy').map((e) => e.uid) };
    // An encounter can put an enemy on the ally cursor (`allyTargets`: Diego holds space for the Great Tuber).
    // SPLATTER (`notSlime`) reaches only a bandmate who is dry.
    if (mode === 'ally') return { mode, targets: [...this.living('party').filter((e) => (!move.notSelf || e !== c) && (!move.notSlime || !this.isSlime(e)) && (!move.needsInstrument || e.equip.instrument)), ...this.allyTargets()].map((e) => e.uid) };
    if (mode === 'party') return { mode, targets: this.living('party').map((e) => e.uid) };
    // A revive riff (Pit Rule) picks from the band members who are down, the way a revive item does.
    if (mode === 'fallen') return { mode: 'ally', targets: this.fallen().map((e) => e.uid) };
    if (mode === 'self') return { mode, targets: [c.uid] };
    return { mode, targets: this.targetable('enemy').map((e) => e.uid) };
  }

  /** Enemies an ally riff can be aimed at in this fight (`encounter.allyTargets`, by enemy id). */
  allyTargets() {
    const ids = this.encounter.allyTargets || [];
    return ids.length ? this.targetable('enemy').filter((e) => ids.includes(e.id) || ids.includes(e.uid)) : [];
  }

  // ---- events --------------------------------------------------------------------------------

  emit(ev) {
    this.events.push(ev);
    return ev;
  }

  /** Take every pending presentation event. */
  drain() {
    const out = this.events;
    this.events = [];
    return out;
  }

  /** Every piece of gear a combatant has on, whatever slot it sits in (instrument, rig, wear, sticker). */
  equipped(actor) {
    const table = this.data.equipment || {};
    const on = (actor && actor.equip) || {};
    return slotsOf(on, table).map((slot) => (on[slot] ? table[on[slot]] : null)).filter(Boolean);
  }

  /** Somebody is playing the drums behind glass, with the glass (the Quiet Kit): every THUD is a tasteful one. */
  get tasteful() { return this.party().some((c) => this.equipped(c).some((g) => g.tasteful)); }

  text(text) { return this.emit({ type: 'text', text }); }
  /**
   * What the scene draws for an action (ARCHITECTURE.md section 8.7). It changes nothing in the fight.
   * `kind`: strum | move | item | cmd | accent, `id` the riff, skill, item or command, `targets` who it is for.
   */
  fx(actor, kind, id, targets = [], extra = {}) {
    return this.emit({ type: 'fx', who: actor.uid, kind, id, targets: targets.filter(Boolean).map((t) => t.uid), quiet: !!this.quiet, toon: this.hitToon, ...extra });
  }
  /** The same for a move two of them play. A Sync's recipe has the first name on it as `actor`, whoever called it. */
  fxPair(actor, partner, move, targets) {
    if (!partner) return this.fx(actor, 'move', move.id, targets);
    const [a, b] = move.sync && move.sync[0] === partner.id ? [partner, actor] : [actor, partner];
    return this.fx(a, 'move', move.id, targets, { partner: b.uid });
  }
  say(who, text, extra = {}) {
    if (isBrainThinks(who, text)) this.stats.brainThinks += 1;
    return this.emit({ type: 'say', who, text, ...extra });
  }
  caption(text) { return this.emit({ type: 'caption', text }); }
  /** `{ tip: true }` renders the toast as onboarding (beige): tutorials and help lines. */
  toast(text, { tip = false } = {}) { return this.emit({ type: 'toast', text, tip: !!tip }); }

  hook(name, ...args) {
    const fn = this.script && this.script[name];
    if (typeof fn !== 'function') return;
    const r = fn(this, ...args);
    if (Array.isArray(r)) for (const ev of r) this.emit(ev);
  }

  // ---- round / turn flow -----------------------------------------------------------------------

  /** Begin the battle: onStart hook, then round 1. */
  start() {
    this.emit({ type: 'start', encounterId: this.encounterId });
    // A sticker that starts the fight louder (LOT C): the largest one worn, once.
    const plus = Math.max(0, ...this.party().map((c) => this.equipped(c).reduce((n, g) => n + (g.toonStart || 0), 0)));
    if (plus > 0) this.meter = Math.min(F.METER_MAX, this.meter + plus);
    this.emit({ type: 'meter', value: this.meter, level: this.toonLevel });
    this.toonFired = this.toonLevel;
    // A field status that changes a member's sheet shows from the first frame (BRUISED).
    for (const c of this.party()) if (hasStatus(c, 'BRUISED') || c.moodLock) this.updateMood(c);
    this.hook('onStart');
    if (!this.ended) this.beginRound();
    return this;
  }

  rollOrder() {
    const roster = (c) => (c.side === 'party' ? ROSTER_ORDER.indexOf(c.id) : 100 + c.slot);
    const rolled = this.living().filter((c) => !(c.traits && c.traits.noTurn)).map((c) => ({ c, init: F.initiative(this.eff(c).spd, this.rng.int(0, 3)) }));
    // HEAVY: the same roll, slowest first. Ties still go to the band.
    const way = this.heavy ? -1 : 1;
    rolled.sort((a, b) => (way * (b.init - a.init)) || ((a.c.side === 'party' ? 0 : 1) - (b.c.side === 'party' ? 0 : 1)) || (roster(a.c) - roster(b.c)));
    // Touched from behind: the enemy gets round 1 first (DESIGN "Exploration & interaction").
    if (this.ambush && this.round === 1) rolled.sort((a, b) => (a.c.side === 'enemy' ? 0 : 1) - (b.c.side === 'enemy' ? 0 : 1));
    // DRAGGING: behind the beat. Whoever carries it plays last, whatever they rolled.
    // `traits.actsLast` is the same rule for an enemy that always closes the round (Laserstein announcing a course).
    const last = (c) => (hasFlag(c, 'last') || (c.traits && c.traits.actsLast) ? 1 : 0);
    rolled.sort((a, b) => last(a.c) - last(b.c));
    // The setlist: a fast song puts the band in first, a slow one puts it in last.
    const fx = this.song && this.song.effect;
    if (fx && fx.first) rolled.sort((a, b) => (a.c.side === 'party' ? 0 : 1) - (b.c.side === 'party' ? 0 : 1));
    if (fx && fx.last) rolled.sort((a, b) => (a.c.side === 'party' ? 1 : 0) - (b.c.side === 'party' ? 1 : 0));
    const ids = rolled.map((r) => r.c.uid);
    if (this.blocking && this.blocking.round === this.round) {
      const first = this.blocking.order.filter((u) => ids.includes(u));
      this.blocking = null;
      return [...first, ...ids.filter((u) => !first.includes(u))];
    }
    return ids;
  }

  beginRound() {
    this.round += 1;
    for (const c of this.combatants) c.acted = false;
    this.riffedThisRound = new Set();
    this.usedThisRound = new Set();
    if (this.cards) this.cards.newRound();
    this.song = songOfRound(this.songs, this.round);
    this.order = this.rollOrder();
    this.turnIndex = -1;
    this.current = null;
    this.emit({ type: 'round', n: this.round });
    this.emit({ type: 'setlist', order: this.getTurnOrder() });
    if (this.song) {
      this.emit({ type: 'song', id: this.song.id, title: this.song.title, n: this.round, of: this.songs.length, stage: this.song.stage || null });
      if (this.song.line) this.text(this.song.line);
      if (this.song.effect.toon) this.addToon(this.song.effect.toon, 'song');
    }
    this.ringDrone();
    this.ringEchoes();
    // On His Back (Salamander): the first PHYS hit each round goes over him. FLAT comes back at the top of every round.
    for (const c of this.living('enemy')) if (c.traits.onHisBack && !hasStatus(c, 'FLAT')) applyStatus(c, 'FLAT', 0);
    for (const c of this.living('enemy')) if (c.schedule || c.reach) this.emitSchedule(c);
    this.hook('onRound', this.round);
    this.checkEnd();
  }

  /** DRONE (Chapter 8): one key, held. The band gets AMP at the top of each round it lasts, while Phoenix can hold it. */
  ringDrone() {
    const d = this.drone;
    if (!d) return;
    const who = this.find(d.who);
    if (!who || !this.isAlive(who)) { this.drone = null; return; }
    this.text('The key is still down.');
    for (const m of this.living('party')) this.changeAmp(m, d.amp);
    d.left -= 1;
    if (d.left <= 0) this.drone = null;
  }

  /** Sustain: the note played last round is still going. It hits again, free, at the top of this one. */
  ringEchoes() {
    for (const c of this.party()) {
      const echo = c.echo;
      if (!echo || echo.round > this.round) continue;
      c.echo = null;
      if (!this.isAlive(c) || this.ended) continue;
      const r = this.moveFor(c, echo.riff);
      let t = this.find(echo.target);
      if (!t || !this.isAlive(t) || hasFlag(t, 'untargetable')) t = this.targetable('enemy')[0] || null;
      if (!r || !t) continue;
      this.text(`${c.name}'s note is still going.`);
      this.emit({ type: 'anim', who: c.uid, key: r.anim || 'riff' });
      this.applyMove(c, { ...r, echo: false }, [t], 'riff');
      this.checkEnd();
    }
  }

  /** Polyrhythm: a hit that comes round again as the round ends, at a share of its POW. */
  ringRepeats() {
    for (const c of this.party()) {
      const rep = c.repeat;
      if (!rep) continue;
      c.repeat = null;
      if (!this.isAlive(c) || this.ended) continue;
      const r = this.moveFor(c, rep.riff);
      let t = this.find(rep.target);
      if (!t || !this.isAlive(t) || hasFlag(t, 'untargetable')) t = this.targetable('enemy')[0] || null;
      if (!r || !t) continue;
      this.text(`${c.name} comes round again.`);
      this.emit({ type: 'anim', who: c.uid, key: r.anim || 'riff' });
      this.applyMove(c, { ...r, pow: Math.floor(r.pow * rep.mult), repeatEnd: 0 }, [t], 'riff');
      this.checkEnd();
    }
  }

  endRound() {
    for (const c of this.combatants) {
      if (!c.present) continue;
      // MELTING: 5% of max HP at the end of each round, never below 1 (it cannot knock Phoenix out).
      if (hasStatus(c, 'MELTING') && this.isAlive(c) && c.hp > 1) {
        const drip = Math.min(c.hp - 1, Math.max(1, Math.floor(c.maxHp * 0.05)));
        c.hp -= drip;
        this.emit({ type: 'damage', target: c.uid, amount: drip, crit: false, miss: false, source: 'status', status: 'MELTING', scripted: true });
        this.updateMood(c);
      }
      // GRINDING: he is trying to play something his arms cannot count. A bar of thirteen stops it for the round.
      if (hasStatus(c, 'GRINDING') && this.isAlive(c) && c.hp > 1 && c.gridRound !== this.round) {
        const spark = Math.min(c.hp - 1, Math.max(1, Math.floor((c.maxHp * GRINDING_PCT) / 100)));
        c.hp -= spark;
        this.emit({ type: 'sfx', name: 'sticky_spark' });
        this.emit({ type: 'damage', target: c.uid, amount: spark, crit: false, miss: false, source: 'status', status: 'GRINDING', scripted: true });
      }
      for (const id of tickRound(c)) {
        this.emit({ type: 'status', target: c.uid, status: id, on: false });
        if (id === 'BRISTLING' || id === 'RESOLVED') this.updateMood(c);
      }
      if (c.bar && c.bar.held > 0) c.bar.held -= 1;
      // A piece that gives some of it back (the Signature Cardigan): a share of max HP, at the end of every round.
      const back = c.side === 'party' && this.isAlive(c) && c.hp < c.maxHp ? this.equipped(c).reduce((n, g) => n + (g.regen || 0), 0) : 0;
      if (back > 0) this.healHp(c, Math.max(1, Math.floor((c.maxHp * back) / 100)));
      // Compound: an enemy with the trait is `compound` percent more of a problem for every round it has stood.
      if (c.side === 'enemy' && c.traits && c.traits.compound && this.isAlive(c)) {
        c.atkPct = (c.atkPct || 0) + c.traits.compound;
        if (!this.compounded && c.traits.compoundLine) { this.compounded = true; this.text(c.traits.compoundLine); }
      }
    }
    if (this.cord && this.round >= this.cord.until) this.cord = null;
    this.ringRepeats();
    if (this.ended) return;
    // The end of every round puts letters out (the map's `decay`).
    if (this.noise && !this.hush) this.addNoise(-this.noise.decay, 'decay');
    // The setlist: a long song leaves room to breathe.
    if (this.song && this.song.effect.amp) for (const m of this.living('party')) this.changeAmp(m, this.song.effect.amp);
    this.emit({ type: 'roundEnd', n: this.round });
    this.hook('onRoundEnd', this.round);
  }

  /**
   * Advance to the next actor. Returns { actor, needsInput } or null when the battle has ended.
   * Handles round changes, KO/fled skips, DAZED, Buzzkill and the onTurnStart hook.
   */
  advance() {
    for (let guard = 0; guard < 1000; guard++) {
      if (this.ended) return null;
      // A script asked the player something: nothing moves until the scene answers it (see prompt()).
      if (this.pendingPrompt) return { actor: null, needsInput: false, prompt: this.pendingPrompt };
      // The last command: whoever it belongs to has the window until they press it. There is no order to be in.
      if (this.finale) {
        const last = this.find(this.finale.who);
        this.current = last;
        return { actor: last, needsInput: true };
      }
      if (this.countedIn) {
        // COUNT IN (Lucky, Chapter 9): the bandmate plays now, inside Lucky's turn, whether or not they have been up yet.
        const { uid, pct } = this.countedIn;
        const next = this.find(uid);
        this.countedIn = null;
        if (next && this.isAlive(next)) {
          next.counted = { pct, acted: next.acted };
          next.acted = false;
          this.current = next;
          this.emit({ type: 'turn', who: next.uid, counted: pct });
          return { actor: next, needsInput: next.controllable && !next.auto && !this.inputLocked };
        }
      }
      if (this.extraTurn) {
        // Long Leg does not end the turn: the same member chooses again.
        const again = this.find(this.extraTurn);
        this.extraTurn = null;
        if (again && this.isAlive(again) && !again.acted) {
          this.current = again;
          return { actor: again, needsInput: again.side === 'party' && again.controllable && !again.auto && !this.inputLocked };
        }
      }
      this.turnIndex += 1;
      if (this.turnIndex >= this.order.length) {
        this.endRound();
        if (this.ended) return null;
        if (this.finale) continue; // the script has emptied the SETLIST: there is no next round
        this.beginRound();
        if (this.ended) return null;
        continue;
      }
      const actor = this.find(this.order[this.turnIndex]);
      if (!actor || !this.isAlive(actor) || actor.acted) continue;
      actor.tuning = false;
      // HIDING: no turn at all, and nothing is said about it. The rally brings them back.
      if (hasStatus(actor, 'HIDING')) { actor.acted = true; continue; }
      const skip = (actor.status || []).find((s) => STATUS[s.id] && STATUS[s.id].skipsTurn);
      if (skip) {
        removeStatus(actor, skip.id);
        this.emit({ type: 'status', target: actor.uid, status: skip.id, on: false });
        this.emit({ type: 'skip', who: actor.uid, reason: skip.id });
        const line = STATUS[skip.id].skipLine;
        this.text(line ? line.replace('{name}', actor.name) : (skip.id === 'STUNNED' ? `${actor.name} is stunned!` : `${actor.name} is dazed!`));
        actor.acted = true;
        if (actor.schedule) this.skipStep(actor);
        this.hook('onSkip', actor, skip.id);
        if (this.ended) return null;
        continue;
      }
      if (hasStatus(actor, 'CONFUSED')) {
        this.emit({ type: 'turn', who: actor.uid });
        this.emit({ type: 'skip', who: actor.uid, reason: 'CONFUSED' });
        this.text(actor.traits.confusedLine || `${actor.name} has lost the one.`);
        actor.acted = true;
        this.hook('onSkip', actor, 'CONFUSED');
        if (this.ended) return null;
        continue;
      }
      // REVERENT: the turn comes and goes, and the status stays. What they say about it is the script's.
      const kept = (actor.status || []).find((s) => STATUS[s.id] && STATUS[s.id].keepsTurn);
      if (kept) {
        this.emit({ type: 'turn', who: actor.uid });
        this.emit({ type: 'skip', who: actor.uid, reason: kept.id });
        actor.acted = true;
        this.hook('onSkip', actor, kept.id);
        if (this.ended) return null;
        continue;
      }
      if (actor.traits.buzzkill && this.round >= 2 && this.rng.chance(actor.traits.buzzkill * 100)) {
        const lines = actor.traits.buzzkillLines || ['...'];
        const line = lines[this.buzzkillIndex % lines.length];
        this.buzzkillIndex += 1;
        this.emit({ type: 'skip', who: actor.uid, reason: 'BUZZKILL' });
        this.say(actor.id, line, { portrait: 'brian_smug' });
        actor.acted = true;
        continue;
      }
      this.current = actor;
      this.emit({ type: 'turn', who: actor.uid });
      if (actor.maxBreath) this.changeBreath(actor, BREATH.regen);
      if (actor.thinking) { actor.thinking = false; actor.encores = 1; this.text(`${actor.name} has thought about it.`); }
      if (removeStatus(actor, 'POURED')) this.emit({ type: 'status', target: actor.uid, status: 'POURED', on: false });
      this.hook('onTurnStart', actor);
      if (this.ended) return null;
      if (actor.acted || !this.isAlive(actor)) continue; // a hook may consume the turn
      const needsInput = actor.side === 'party' && actor.controllable && !actor.auto && !this.inputLocked;
      if (needsInput) this.openWindow(actor);
      return { actor, needsInput };
    }
    return null;
  }

  /** AI decision for enemies, AUTO allies, and locked-input party members (they STRUM). */
  decide(actor) {
    // A script can decide for somebody (Dad only talks: scripts/ch09.js).
    const told = this.script && typeof this.script.onDecide === 'function' ? this.script.onDecide(this, actor) : null;
    if (told) return told;
    // A lock fires on the turn after it was set, at whoever it was set on (telegraphed skills).
    if (actor.lock) {
      const t = this.find(actor.lock.target);
      if (t && this.isAlive(t) && !hasFlag(t, 'untargetable')) return { cmd: 'skill', skill: actor.lock.fire, target: [t.uid], locked: true };
      this.breakLock(actor, { silent: true });
    }
    // An announced reach fires on the enemy's next turn, unless something withdrew it first.
    if (actor.reach) {
      const r = actor.reach;
      actor.reach = null;
      this.emitSchedule(actor);
      return { cmd: 'skill', skill: r.fire, reached: true };
    }
    if (actor.schedule && actor.schedule.length) return this.takeStep(actor);
    if (actor.plan) {
      // Second Opinion read this turn ahead of time. It happens as read, unless whoever it was aimed at is gone.
      const plan = actor.plan;
      actor.plan = null;
      const aimed = [].concat(plan.target || []).map((u) => this.find(u));
      if (aimed.every((t) => t && this.isAlive(t) && !hasFlag(t, 'untargetable'))) return plan;
    }
    if (actor.side === 'enemy' || actor.auto) return AI.decide(this, actor, this.rng);
    const targets = this.living('enemy');
    return targets.length ? { cmd: 'strum', target: this.rng.pick(targets).uid } : { cmd: 'tune' };
  }

  /**
   * Second Opinion (Phoenix, BRAIN): decide an enemy's next move now, say it, and hold it to that. A locked enemy's
   * next move is already known: the shot.
   */
  planFor(enemy, n = 1) {
    if (!enemy || enemy.side !== 'enemy' || !this.isAlive(enemy)) return null;
    // A quantized enemy has nothing to decide: its next moves are its schedule, and the SETLIST already shows four.
    if ((enemy.schedule && enemy.schedule.length) || enemy.reach) {
      const ahead = this.planAhead(enemy, Math.max(1, n));
      this.emitSchedule(enemy);
      if (n <= 1 && ahead[0]) this.text(`Next: ${ahead[0].name}.`);
      return n <= 1 ? (ahead[0] || null) : ahead;
    }
    let plan = enemy.plan;
    if (!plan) {
      if (enemy.lock) plan = { cmd: 'skill', skill: enemy.lock.fire, target: [enemy.lock.target], locked: true };
      else {
        plan = AI.decide(this, enemy, this.rng);
        if (plan && plan.cmd === 'skill' && !(plan.target && plan.target.length)) {
          const move = this.moveFor(enemy, plan.skill);
          const picked = AI.resolveTargets(this, enemy, plan.mode || (move && move.target) || 'random', move);
          plan = { ...plan, target: picked.map((t) => t.uid) };
        }
        enemy.plan = plan;
      }
    }
    const move = plan && plan.skill ? this.moveFor(enemy, plan.skill) : null;
    const name = (move && move.name) || (plan && plan.cmd) || '...';
    const aimed = [].concat((plan && plan.target) || []).map((u) => this.find(u)).filter(Boolean);
    const at = aimed.length === 1 ? aimed[0].name : (aimed.length > 1 ? 'the band' : null);
    this.emit({ type: 'plan', who: enemy.uid, move: name, targets: aimed.map((t) => t.uid) });
    this.text(at ? `Next: ${name}, at ${at}.` : `Next: ${name}.`);
    return plan;
  }

  // ---- actions ---------------------------------------------------------------------------------

  /**
   * Perform an action for a combatant. Action shapes:
   *   { cmd: 'strum', target }  { cmd: 'riff', riff, target? }  { cmd: 'sync', sync }  { cmd: 'noise', word, target? }
   *   { cmd: 'item', item, target? }  { cmd: 'tune' }  { cmd: 'bail' }  { cmd: 'skill', skill, target: uid[] }  { cmd: 'flee' }  { cmd: 'wait' }
   */
  act(uid, action) {
    const actor = this.find(uid);
    if (!actor || this.ended) return false;
    if (!this.isAlive(actor)) { this.warn(`act: ${uid} cannot act`); return false; }
    const a = { ...action };
    this.log.push({ round: this.round, who: uid, action: a });
    this.actionStats = { hits: 0, misses: 0 };
    this.actionGrid = null;
    this.ampPaid = 0;
    // A locked command is refused with its reason. A script's own forced action is not a choice and is not asked.
    if (actor.side === 'party' && !a.scripted && a.cmd !== 'skill') {
      const why = this.lockFor(actor, { cmd: a.cmd === 'sync' || a.cmd === 'terms' ? 'riff' : a.cmd }) || ((a.cmd === 'riff' || a.cmd === 'sync') ? this.lockFor(actor, { riff: a.riff || a.sync }) : null);
      if (why) { this.text(why); return false; }
    }
    // Lock In (Phoenix, BASS): acting directly after the drummer is worth 30%. DRAGGING never locks in.
    const prev = this.lastActed ? this.find(this.lastActed) : null;
    actor.lockedIn = actor.side === 'party' && this.hasNode(actor, 'lock_in') && !hasStatus(actor, 'DRAGGING') && !!prev && prev !== actor && !!(prev.traits && prev.traits.drummer);
    let ok = true;
    switch (a.cmd) {
      case 'strum': ok = this.doStrum(actor, a); break;
      case 'riff': ok = this.doRiff(actor, a); break;
      case 'sync': ok = this.doSync(actor, a); break;
      case 'terms': ok = this.doTerms(actor, a); break;
      case 'noise': ok = this.doNoise(actor, a); break;
      case 'item': ok = this.doItem(actor, a); break;
      case 'tune': ok = this.doTune(actor); break;
      case 'bail': ok = this.doBail(actor); break;
      case 'talk': ok = this.doTalk(actor, a); break;
      case 'cards': ok = this.doCards(actor, a); break;
      case 'finale': ok = this.doFinale(actor); break;
      case 'bajonka': ok = this.doBajonka(actor, a); break;
      case 'hush': ok = this.doHush(actor, a); break;
      case 'listen': ok = this.doListen(actor); break;
      case 'still': ok = this.doStill(actor, a); break;
      case 'part': ok = this.doPart(actor, a); break;
      case 'balloon': this.hook('onBalloon', actor, a); break;
      case 'skill': ok = this.doSkill(actor, a); break;
      case 'flee': this.leave(actor, 'flee'); break;
      case 'wait': this.text(a.line ? a.line.replace('{name}', actor.name) : `${actor.name} waits.`); break;
      default: this.warn(`act: unknown cmd ${a.cmd}`); ok = false;
    }
    if (!ok) { actor.lockedIn = false; return false; }
    if (actor.side === 'party') this.afterBand(actor, a);
    else {
      // COMMUNED and COWARD are one attack long. A balloon somebody slapped was still an attack.
      for (const id of ['COMMUNED', 'COWARD']) if (hasStatus(actor, id) && (a.cmd === 'balloon' || this.actionStats.hits + this.actionStats.misses > 0)) {
        removeStatus(actor, id);
        this.emit({ type: 'status', target: actor.uid, status: id, on: false });
      }
      this.answerBack(actor);
    }
    if (actor.lockedIn && ['strum', 'riff', 'sync', 'noise', 'terms'].includes(a.cmd)) this.text(`${actor.name} locks in.`);
    actor.lockedIn = false;
    // Overthink: the turn after it is two turns.
    if (actor.encores > 0 && this.extraTurn !== actor.uid && this.isAlive(actor)) { actor.encores -= 1; this.extraTurn = actor.uid; }
    // A riff that keeps the turn (Long Leg) leaves the member up; anything else ends it.
    if (this.extraTurn !== actor.uid) { actor.acted = true; this.lastActed = actor.uid; }
    // COUNT IN: the turn was Lucky's. Whoever was counted in still has their own, if they had not taken it.
    if (actor.counted && this.extraTurn !== actor.uid) { actor.acted = actor.counted.acted; actor.counted = null; }
    // Walking Line counts uses in a row: any other action breaks the streak.
    if (actor.side === 'party' && this.extraTurn !== actor.uid) {
      const played = a.cmd === 'riff' ? a.riff : null;
      if (played !== actor.lastRiff) actor.rampN = 0;
      actor.lastRiff = played;
    }
    if (actor.lostLock && a.cmd === 'skill') actor.lostLock = false; // the turn after a broken lock has been spent (Bump)
    // A BAJONKA turn adds nothing to the Punk meter: nobody saw anything.
    if (actor.side === 'party' && a.cmd !== 'bajonka') {
      if (actor.auto) {
        const per = (actor.forms && actor.form && actor.forms[actor.form] && actor.forms[actor.form].toonPerAction) ?? actor.toonPerAction;
        if (per) this.addToon(per, 'ryan');
      }
      for (const piece of this.equipped(actor)) if (piece.toonPerAction) this.addToon(piece.toonPerAction, 'sticker');
    }
    // The room's word: what was played lights letters, and the tenth is a Shush as soon as the action has resolved.
    if (this.noise) {
      this.addNoise(this.loudness(actor, a), a.cmd);
      actor.actedOnce = true;
    }
    // The cycle judge: every action that makes a sound was judged by the scene, and the script decides what it means.
    if (this.judge === 'cycle' && actor.side === 'party' && LOUD_CMDS.includes(a.cmd) && !a.scripted) {
      const grid = this.actionGrid;
      this.hook('onCycle', actor, a, grid != null ? { cycle: 'grid', accents: grid } : { cycle: a.cycle || 'off', accents: null });
    }
    this.hook('onAction', actor, a);
    if (this.noise && this.noise.pending && !this.ended) this.shush();
    this.checkEnd();
    return true;
  }

  /** Tier 3, after something the band did: what a miss gives back, and what a wait is spent on. */
  afterBand(actor, a) {
    // It's a Mistake: a miss gives back half of what it cost, and it was funny.
    const wise = this.living('party').find((c) => this.hasNode(c, 'its_a_mistake'));
    if (wise && this.actionStats.misses > 0) {
      this.text(`${wise.name}: "It's a mistake."`);
      if (this.ampPaid > 1) this.changeAmp(actor, Math.floor(this.ampPaid / 2));
      this.addToon(TIER3.mistakeToon, 'riff');
    }
    // Fifteen Minutes: whatever lands the blow, or misses with it, uses the wait up.
    const r = a.cmd === 'riff' ? this.moveFor(actor, a.riff) : null;
    if (actor.rested && (this.actionStats.hits > 0 || this.actionStats.misses > 0)) actor.rested = 0;
    // Sidechain: every time the drummer lands one, Phoenix's next riff ducks under it and comes back up louder.
    if (a.cmd === 'riff' && actor.sidechain > 0 && (this.actionStats.hits > 0 || this.actionStats.misses > 0)) actor.sidechain = 0;
    if (actor.traits && actor.traits.drummer && this.actionStats.hits > 0) {
      for (const c of this.living('party')) if (c !== actor && this.hasNode(c, 'sidechain')) c.sidechain = Math.min(SIDECHAIN.max, (c.sidechain || 0) + 1);
    }
    if (actor.waited > 0 && (this.actionStats.hits > 0 || this.actionStats.misses > 0) && !(r && r.hold)) actor.waited = 0;
  }

  /** Angry Cat: while BRISTLING, Lucky answers every hit that landed on them. */
  answerBack(foe) {
    const waiting = this.answers;
    this.answers = [];
    for (const uid of waiting) {
      const cat = this.find(uid);
      if (this.ended || !this.isAlive(cat) || !this.isAlive(foe) || hasFlag(foe, 'untargetable')) return;
      this.text(`${cat.name} hits back.`);
      this.fx(cat, 'move', 'angry_cat', [foe]);
      this.attack(cat, foe, { id: 'angry_cat', name: 'Angry Cat', kind: 'riff', branch: 'slime', freq: 'PHYS', pow: TIER3.angryCat }, { source: 'counter' });
    }
  }

  /** Root, Fifth: once a round Phoenix adds a note after a bandmate's riff, at whoever it was for. */
  rootFifth(actor, targets) {
    const p = this.living('party').find((c) => c !== actor && this.hasNode(c, 'root_fifth'));
    if (!p || this.ended || this.usedThisRound.has(`${p.uid}:root_fifth`) || hasStatus(p, 'DEAF') || hasStatus(p, 'HIDING') || hasStatus(p, 'CONFUSED')) return;
    const t = (targets || []).find((x) => x && x.side === 'enemy' && this.isAlive(x));
    if (!t) return;
    this.usedThisRound.add(`${p.uid}:root_fifth`);
    this.text(`${p.name} adds the fifth.`);
    this.fx(p, 'move', 'root_fifth', [t]);
    this.attack(p, t, { id: 'root_fifth', name: 'Root, Fifth', kind: 'riff', branch: 'bass', freq: 'LOW', pow: TIER3.rootFifth }, { source: 'riff' });
  }

  /** Fill: the next bandmate on the SETLIST goes now. */
  cueNext(actor) {
    const next = this.upNext().find((c) => c.side === 'party' && c !== actor);
    if (!next) return;
    this.order.splice(this.order.indexOf(next.uid), 1);
    this.order.splice(this.order.indexOf(actor.uid) + 1, 0, next.uid);
    this.emit({ type: 'setlist', order: this.getTurnOrder() });
    this.text(`${next.name}, go.`);
  }

  // ---- the room's word (docs/chapters/CH03_DESIGN.md "The SHHH meter") -----------------------------------------

  /**
   * Letters an action lights. STRUM 1; a riff with a `freq` 2, or 3 when it hits everyone or several times; a Sync
   * 4; a word 4, 6 or all of them by its Punk level; TUNE puts one out; everything else is silent. `loud` on a riff
   * or an enemy's move overrides its row, and `silent` means 0. Enemies are quiet unless a move says otherwise.
   */
  loudness(actor, a) {
    const z = this.noise;
    if (!z) return 0;
    const party = actor.side === 'party';
    let n = 0;
    if (a.cmd === 'tune') return -1;
    if (a.cmd === 'strum') n = this.quiet && actor.quietStrum ? (actor.quietStrum.loud ?? 1) : 1;
    else if (a.cmd === 'sync' || a.cmd === 'terms') n = 4;
    else if (a.cmd === 'noise') { const w = this.moveFor(actor, a.word); n = Math.min(z.max, WORD_LOUD[Math.max(1, Math.min(3, (w && w.level) || 1))]); }
    else if (a.cmd === 'riff' || a.cmd === 'skill') {
      const r = this.moveFor(actor, a.riff || a.skill);
      if (!r || r.silent) n = 0;
      else if (r.loud !== undefined) n = r.loud;
      else if (!party || !r.freq) n = 0;
      else n = (r.target === 'allEnemies' || r.target === 'all' || r.scatter || (r.hits || 1) > 1) ? 3 : 2;
    }
    if (n <= 0 || !party) return n;
    // Gear: a sticker makes the wearer's first action of the fight silent, a felt pick their next riff, and a cab
    // takes a letter off every riff.
    if (!actor.actedOnce && this.equipped(actor).some((g) => g.silentFirst)) return 0;
    if (a.cmd === 'riff') {
      if (actor.silentNext) { actor.silentNext = false; return 0; }
      n = Math.max(0, n - Math.max(0, ...this.equipped(actor).map((g) => g.quiet || 0)));
    }
    return n;
  }

  /** Light (or put out) letters on the room's word. The tenth sets the Shush for when the action has resolved. */
  addNoise(n, source = '') {
    const z = this.noise;
    if (!z || z.stage || !n) return 0;
    const before = z.letters;
    z.letters = Math.max(0, Math.min(z.max, z.letters + Math.trunc(n)));
    if (z.letters === before) return 0;
    this.emit({ type: 'noise', letters: z.letters, delta: z.letters - before, max: z.max, source });
    if (z.letters >= z.max) {
      // In the silent bar there is no setback to have: the tenth letter is the whole building hearing it.
      if (this.hush) { this.finish('lose'); return z.letters - before; }
      z.pending = true;
    }
    this.hook('onNoise', z.letters, z.letters - before);
    return z.letters - before;
  }

  /**
   * The Shush: the word fills the screen, every band member is SHUSHED until the end of the next round, the Punk
   * meter loses 25, every loud enemy is DAZED for a round, and the word goes dark. A setback, never a loss.
   */
  shush({ scripted = false } = {}) {
    const z = this.noise;
    if (!z) return false;
    z.pending = false;
    z.shushes += 1;
    this.emit({ type: 'shush', word: z.text || z.word, n: z.shushes, scripted });
    for (const c of this.living('party')) this.inflict(c, 'SHUSHED', 2);
    this.setMeter(this.meter - SHUSH_TOON, { source: 'shush' });
    for (const e of this.living('enemy')) if (e.traits && e.traits.loud) this.inflict(e, 'DAZED', 1);
    if (z.letters !== z.reset) { const was = z.letters; z.letters = z.reset; this.emit({ type: 'noise', letters: z.reset, delta: z.reset ? z.reset - was : -z.max, max: z.max, source: 'shush' }); }
    if (z.counter) this.vars[z.counter] = (this.vars[z.counter] || 0) + 1;
    this.hook('onShush', z.shushes);
    return true;
  }

  /**
   * A controllable member's command window is about to open. A talkable enemy's line goes over its head for whoever
   * has TALK, and the first live BAJONKA legend is taught, once.
   */
  openWindow(actor) {
    if (this.hasTalk(actor)) {
      for (const e of this.targetable('enemy')) {
        const st = !this.talkReason(actor, e) ? this.talkState(e) : null;
        if (st && st.says) this.emit({ type: 'bubble', who: e.uid, text: st.says, state: st.id || null });
      }
    }
    const dog = this.bajonkaState(actor);
    if (dog && dog.ready && !this.flags.bajonkaTaught) {
      this.flags.bajonkaTaught = true;
      this.emit({ type: 'legend', who: actor.uid, slide: true });
      this.say('lucky', "That wasn't on there yesterday.");
      const phoenix = this.find('phoenix');
      if (phoenix && this.isAlive(phoenix)) this.say('phoenix', 'My brain thinks a lot happened at the dock.', { portrait: 'phoenix_my_brain_thinks' });
      this.toast('X: BAJONKA. The lights go out. One of them is gone. It costs a page.', { tip: true });
    }
  }

  resolveSingle(actor, target, mode = 'enemy') {
    if (target) {
      const t = this.find(target);
      if (t && this.isAlive(t) && !hasFlag(t, 'untargetable')) return [t];
    }
    return AI.resolveTargets(this, actor, mode === 'enemy' ? 'random' : mode);
  }

  doStrum(actor, a) {
    const targets = this.resolveSingle(actor, a.target, 'enemy');
    if (!targets.length) return false;
    this.emit({ type: 'anim', who: actor.uid, key: 'attack', ...(this.quiet && actor.quietStrum ? { alt: actor.quietStrum.anim } : {}) });
    // SHUSHED: she is looking right at you. A STRUM does half.
    const move = { id: 'strum', name: 'STRUM', kind: 'strum', freq: actor.freq, pow: hasStatus(actor, 'SHUSHED') ? 50 : 100 };
    const res = this.applyMove(actor, move, targets, 'strum');
    // Sticky's STRUM is on his own beat: it sets a crack in something rated for four-four.
    if (res.hits > 0 && actor.traits && actor.traits.grid13) this.addCrack(targets[0]);
    if (res.hits > 0) {
      // STRUM puts 2 AMP in the tank; a rig can make it more (the Feed-Trough Cab: 3).
      this.changeAmp(actor, Math.max(2, ...this.equipped(actor).map((g) => g.strumAmp || 0)));
      this.addToon(res.crits > 0 ? F.TOON_FILL.strumCrit : F.TOON_FILL.strumHit, 'strum');
    }
    return true;
  }

  doRiff(actor, a) {
    const r = this.verse(actor, this.moveFor(actor, a.riff));
    if (!r || r.kind !== 'riff') { this.warn(`riff: unknown ${a.riff}`); return false; }
    if (r.again && !actor.lastVoice) { this.text('There was no first one.'); return false; }
    if (r.note && this.notes >= NOTES.count) { this.text(NOTES.done); return false; }
    if (r.hold && actor.waited >= r.hold.length - 1) { this.text('That is as long as it goes.'); return false; }
    if (r.cord && this.ordinary().length < 2) { this.text('It takes two.'); return false; }
    if (hasStatus(actor, 'DEAF')) { this.text(`${actor.name} can't hear the riff.`); return false; }
    // A PRACTICE riff is only playable by the member who owns its node.
    if (r.node && actor.side === 'party' && !this.hasNode(actor, r.node)) { this.warn(`riff: ${actor.id} has not learned ${r.id}`); return false; }
    const once = this.onceReason(actor, r);
    if (once) { this.text(`${r.name}: ${once}.`); return false; }
    if (actor.side === 'party' && this.needsGuitar(actor, r)) { this.text('No guitar.'); return false; }
    if (r.stance) return this.toggleStance(actor, r);
    if (r.inStance && actor.stance !== r.inStance) { this.text('Only on Cyan.'); return false; }
    const cost = this.riffCost(actor, r);
    if (this.poolFor(actor, r).have < cost) { this.text(`Not enough ${this.poolFor(actor, r).unit}.`); return false; }
    if (r.timed && !this.drummer()) { this.text('Nobody is keeping time.'); return false; }
    if (r.notSelf && !this.living('party').some((c) => c !== actor)) return false;
    if (r.target === 'fallen' && !this.fallen().length) { this.text('Nobody is down.'); return false; }
    if (r.money) { if (this.money - this.moneySpent < r.money) return false; this.moneySpent += r.money; }
    // Time Signature Change: two names on this round's SETLIST trade places. With nobody left to swap it is refused.
    if (r.swapOrder) {
      const pair = this.swapPair(a.swap);
      if (!pair) { this.text('Nobody is left to move.'); return false; }
      a.swap = pair;
    }
    // Security Deposit: up to `max` dollars, POW `pow` a dollar. Unasked (a test, AUTO), it pays all it can.
    let dollars = 0;
    if (r.perDollar) {
      const have = Math.max(0, this.money - this.moneySpent);
      dollars = Math.max(0, Math.min(r.perDollar.max, have, a.dollars === undefined ? r.perDollar.max : Math.floor(Number(a.dollars) || 0)));
      a.dollars = dollars;
    }
    if (this.freeRiff && actor.side === 'party') { this.freeRiff = false; if (r.amp) this.text('That one is on the house.'); }
    if (this.usesBreath(actor, r)) this.changeBreath(actor, -cost); else { this.changeAmp(actor, -cost); this.ampPaid = cost; }
    if (r.branch === 'voice') actor.lastVoice = r.id;
    if (r.once === 'fight') actor.usedOnce.add(r.id);
    if (r.once === 'round') this.usedThisRound.add(`${actor.uid}:${r.id}`);
    // A timed riff (docs/chapters/CH02_DESIGN.md "The beat"): the scene judged the press against the crash and
    // passes the answer in. On the crash it is a crit, always; off it, it is never one.
    const timing = r.timed ? (a.timing === 'on' ? 'on' : 'off') : null;
    a.timing = timing;
    this.emit({ type: 'anim', who: actor.uid, key: r.anim || 'riff' });
    this.text(`${actor.name}: ${r.name}!`);
    if (timing) this.emit({ type: 'timing', who: actor.uid, result: timing, riff: r.id });
    if (actor.side === 'party') {
      this.stats.riffs[r.id] = (this.stats.riffs[r.id] || 0) + 1;
      if (timing) this.stats[timing === 'on' ? 'cuesHit' : 'cuesMissed'] += 1;
    }
    for (const piece of this.equipped(actor)) {
      if (piece.selfOutOfTune && this.rng.chance(piece.selfOutOfTune)) this.inflict(actor, 'OUT_OF_TUNE', 3, `${actor.name}'s ${piece.crackles || 'pedalboard'} crackles.`);
    }
    if (actor.pedals && actor.pedals.crackle && this.rng.chance(actor.pedals.crackle)) this.inflict(actor, 'OUT_OF_TUNE', 3, `${actor.name}'s boost crackles.`);
    let targets = this.targetsForMove(actor, r, a.target);
    if (r.notSelf) targets = targets.filter((t) => t !== actor);
    if (r.notSelf && !targets.length) targets = this.living('party').filter((c) => c !== actor).slice(0, 1);
    let move = r;
    if (r.perDollar) {
      this.moneySpent += dollars;
      move = { ...move, pow: r.perDollar.pow * dollars };
      this.text(dollars ? `${actor.name} puts down $${dollars}.` : `${actor.name} keeps the deposit.`);
    }
    // SLOW BEAT: the scene judged the hold. On the chord it is the whole thing, and it slows them down; off it, it is half.
    if (r.slow) {
      const on = a.slow === 'on';
      move = { ...move, pow: on ? r.pow : r.slow.off, ...(on ? {} : { status: null }) };
      this.emit({ type: 'sfx', name: on ? 'kurt_chord_far' : 'slow_miss' });
      this.text(on ? 'It lands. Everything waits for it.' : a.slow === 'early' ? 'Early.' : 'Late.');
    }
    // Inner Truth: stronger the further Lucky's color is from pastel.
    if (r.moodPow) move = { ...move, pow: r.moodPow[actor.mood || 'calm'] ?? r.pow };
    // No Solo: more for each bandmate who has already acted this round.
    if (r.actedBonus) move = { ...move, pow: move.pow + r.actedBonus * this.living('party').filter((c) => c !== actor && c.acted).length };
    if (r.swapOrder) this.swapOrder(a.swap[0], a.swap[1]);
    if (r.blockOrder) this.blockScene(actor, a.order);
    if (r.shout) this.text(r.shout);
    if (r.bandBonus && !this.noBandBonus && [...this.riffedThisRound].some((uid) => uid !== actor.uid)) move = { ...r, pow: Math.floor((r.pow * (100 + r.bandBonus)) / 100) };
    // Walking Line: each use in a row adds to the POW, up to `ramp.max` times.
    if (r.ramp && r.ramp.keep) {
      // HEAVIER RIFF: every use this fight adds, in a row or not, and there is no ceiling.
      const used = actor.rampUses[r.id] || 0;
      actor.rampUses[r.id] = used + 1;
      if (used > 0) move = { ...move, pow: move.pow + r.ramp.add * Math.min(r.ramp.max ?? Infinity, used) };
    } else if (r.ramp) {
      const n = actor.lastRiff === r.id ? Math.min(r.ramp.max ?? Infinity, actor.rampN + 1) : 0;
      actor.rampN = n;
      if (n > 0) move = { ...move, pow: move.pow + r.ramp.add * n };
    }
    // Who the picture is shared with: the bandmate it is done to, or the one whose riff this answers.
    const others = [...this.riffedThisRound].filter((uid) => uid !== actor.uid);
    const partner = r.otherStatus ? this.find(r.otherStatus.who) : r.bandBonus && !this.noBandBonus && others.length ? this.find(others[others.length - 1]) : null;
    let res;
    if (r.grid) {
      // A grid action: one bar of thirteen, and each accent the player landed is a hit (docs/chapters/CH03_DESIGN.md
      // "The 13-step grid"). The scene judged the taps and passes them in.
      this.fx(actor, 'move', r.id, targets);
      res = this.playGrid(actor, move, targets, a.taps);
    } else if (r.scatter) {
      // Play Fast: `scatter` hits, each on a random enemy still standing.
      res = { hits: 0, crits: 0, kos: 0, best: 0 };
      for (let i = 0; i < r.scatter; i++) {
        const pool = this.targetable('enemy');
        if (!pool.length) break;
        // An arpeggio goes round the enemies in order. Anything else lands where it lands.
        const t = r.spread ? pool[i % pool.length] : this.rng.pick(pool);
        targets = [t];
        const one = this.applyMove(actor, move, [t], 'riff', { timing });
        res.hits += one.hits; res.crits += one.crits; res.kos += one.kos; res.best = Math.max(res.best, one.best);
      }
    } else {
      const play = () => this.applyMove(actor, move, targets, 'riff', { timing, partner: partner && partner.present && this.isAlive(partner) ? partner : null });
      res = this.usesBreath(actor, r) ? this.voiced(actor, play) : play();
    }
    if (r.shed) {
      // Tupperware: every status comes off, MELTING included. A lock on Phoenix is the drone's, and stays.
      for (const id of clearStatuses(actor)) this.emit({ type: 'status', target: actor.uid, status: id, on: false });
      if (removeStatus(actor, 'MELTING')) this.emit({ type: 'status', target: actor.uid, status: 'MELTING', on: false });
      if (r.selfStatus) this.inflict(actor, r.selfStatus.id, r.selfStatus.turns); // what the riff itself puts on stays (Puddle)
      this.updateMood(actor);
    }
    if (actor.side === 'party' && res && res.hits > 0) this.pedalTail(actor, move, targets);
    if (r.selfTuning) actor.tuning = true;
    if (r.ampGain) this.changeAmp(actor, r.ampGain);
    if (r.bandStatus) for (const m of this.living('party')) this.inflict(m, r.bandStatus.id, r.bandStatus.turns);
    // Officially: every status on everyone ends, friend and enemy. What the story pinned stays.
    if (r.clearAll) {
      for (const c of this.combatants) {
        if (!c.present || !this.isAlive(c)) continue;
        for (const id of clearStatuses(c)) this.emit({ type: 'status', target: c.uid, status: id, on: false });
        this.updateMood(c);
      }
      this.text('Officially, nothing is wrong with anyone.');
    }
    // Polyrhythm: the hit comes round again when the round ends, at a share of its POW.
    if (r.toonPerHit && res.hits) this.addToon(r.toonPerHit * res.hits, 'riff');
    if (r.note) {
      this.notes += 1;
      this.emit({ type: 'note', who: actor.uid, n: this.notes, of: NOTES.count });
      this.text(NOTES.lines[this.notes - 1]);
      if (this.notes === NOTES.count) this.text(NOTES.done);
    }
    if (r.drone) { this.drone = { who: actor.uid, left: r.drone.rounds, amp: r.drone.amp }; this.emit({ type: 'sfx', name: 'drone_on' }); }
    if (r.rests) { actor.rested = r.rests; this.text(`${actor.name} does not play.`); }
    if (r.overthink) { actor.thinking = true; this.text(`${actor.name} is thinking about it.`); }
    if (r.hold) { actor.waited += 1; this.text(actor.waited === 1 ? `${actor.name} waits.` : `${actor.name} is still waiting.`); }
    if (r.cord) this.tie(targets[0]);
    if (r.cueNext) this.cueNext(actor);
    if (r.repeatEnd && targets[0]) actor.repeat = { riff: r.id, target: targets[0].uid, mult: r.repeatEnd, round: this.round };
    if (r.freeNextRiff) this.freeRiff = true;
    if (r.echo && targets[0]) actor.echo = { riff: r.id, target: targets[0].uid, round: this.round + 1 };
    if (r.keepTurn) this.extraTurn = actor.uid;
    // COUNT IN: the scene judged the press on the four.
    if (r.countIn && targets[0]) {
      const on = a.count !== 'off';
      this.countedIn = { uid: targets[0].uid, pct: on ? r.countIn.on : r.countIn.off };
      this.text(on ? `On the four. ${targets[0].name}!` : `Close. ${targets[0].name}!`);
    }
    // Pivot: what it cannot stand and what it shrugs off trade places.
    if (r.pivot) for (const t of targets) { [t.weak, t.resist] = [[...(t.resist || [])], [...(t.weak || [])]]; this.text(`${t.name} has pivoted.`); }
    this.riffedThisRound.add(actor.uid);
    if (r.pow) this.rootFifth(actor, targets);
    if (timing === 'on') { this.onBeatCount += 1; this.addToon(TOON_ON_CRASH, 'crash'); }
    if (r.id === 'guitar_swing' && res.best > this.bestSwing) this.bestSwing = res.best;
    if (r.scan) this.addToon(F.TOON_FILL.scan, 'scan');
    else this.addToon(F.TOON_FILL.riff, 'riff');
    if (r.toon && !r.scan) this.addToon(r.toon, 'riff');
    return true;
  }

  /** Cordwood: two ordinary enemies stuck to each other. Both lose their next turn, and each feels half of the other's hits. */
  tie(first) {
    const other = this.ordinary().filter((e) => e !== first).sort((a, b) => Math.abs(a.slot - first.slot) - Math.abs(b.slot - first.slot) || a.slot - b.slot)[0];
    if (!other) return;
    this.cord = { uids: [first.uid, other.uid], until: this.round + 1 };
    for (const e of [first, other]) this.inflict(e, 'STUCK', 1);
    this.text(`${first.name} and ${other.name} are one thing now.`);
  }

  /**
   * CYAN, on or off (docs/chapters/CH07_DESIGN.md "Party and progression"). It is a row in RIFF, it does not use the turn,
   * and it lasts until it is pressed again or the show ends. The save never learns about it.
   */
  toggleStance(actor, r) {
    const next = actor.otherStance;
    if (!next) { this.warn(`stance: ${actor.id} has no ${r.stance}`); return false; }
    this.usedThisRound.add(`${actor.uid}:${r.id}`);
    const now = Object.fromEntries(Object.keys(next).map((k) => [k, actor[k]]));
    Object.assign(actor, next);
    actor.otherStance = now;
    const on = actor.stance === r.stance;
    this.emit({ type: 'stance', who: actor.uid, stance: actor.stance, sheet: actor.sprite, portrait: actor.portrait, beige: this.toonBeige() });
    this.fx(actor, 'move', r.id, [actor]);
    this.text(on ? r.onLine : r.offLine);
    this.extraTurn = actor.uid;
    return true;
  }

  /** Block the Scene: next round the band goes on first, in the order she says. Anyone she does not name follows. */
  blockScene(actor, order) {
    const band = this.living('party').map((c) => c.uid);
    const said = (Array.isArray(order) ? order : []).filter((u, i, l) => band.includes(u) && l.indexOf(u) === i);
    this.blocking = { round: this.round + 1, order: [...said, ...band.filter((u) => !said.includes(u))] };
    this.text(`Places: ${this.blocking.order.map((u) => this.find(u).name).join(', ')}.`);
  }

  doSync(actor, a) {
    const s = this.moveFor(actor, a.sync);
    if (!s || s.kind !== 'sync') { this.warn(`sync: unknown ${a.sync}`); return false; }
    const partnerId = a.partner || (s.sync || s.pair || []).find((p) => p !== actor.id);
    const partner = this.find(partnerId);
    if (!partner || !this.isAlive(partner) || partner.acted || hasFlag(partner, 'keepsTurn') || hasStatus(partner, 'DEAF') || hasStatus(actor, 'DEAF')) return false;
    if (!s.aiOnly && (actor.amp < (s.amp || 0) || partner.amp < (s.amp || 0))) return false;
    // Only slime can Sync: a Sync with parts is refused while either partner is dry, with the line that says so.
    if (s.parts && actor.side === 'party' && !a.scripted) {
      const r = this.syncReason(actor, s, s.id);
      if (r.hidden || r.reason) { if (r.reason) this.text(r.reason); return false; }
    }
    if (s.clause && actor.side === 'party') {
      const r = this.syncReason(actor, s, s.id);
      if (r.hidden || r.reason) { if (r.reason) this.text(r.reason); return false; }
    }
    if (s.minToon && this.meter < s.minToon) return false;
    this.changeAmp(actor, -(s.amp || 0));
    this.changeAmp(partner, -(s.amp || 0));
    partner.acted = true;
    this.emit({ type: 'anim', who: actor.uid, key: 'riff' });
    this.emit({ type: 'anim', who: partner.uid, key: 'riff' });
    this.emit({ type: 'sync', who: actor.uid, partner: partner.uid, sync: s.id });
    this.text(`${actor.name} + ${partner.name}: ${s.name}!`);
    if (s.grid) {
      const drummer = partner.traits && partner.traits.grid13 ? partner : actor;
      this.fxPair(actor, partner, s, []);
      this.playGrid(drummer, s, [], a.taps, 'sync', drummer === partner ? actor : partner);
    }
    else if (s.clause) this.doFinePrint(actor, partner, s, a.target);
    else {
      const targets = s.target === 'party' ? [actor, partner] : this.targetsForMove(actor, s, a.target || null);
      this.applyMove(actor, s, targets, 'sync', { partner });
    }
    // A Sync can put something on the whole band (Rhythm Section's TEMPO UP, Low End, Man's half damage).
    if (s.bandStatus) for (const m of this.living('party')) this.inflict(m, s.bandStatus.id, s.bandStatus.turns);
    this.addToon(F.TOON_FILL.sync + (s.toon || 0), 'sync');
    return true;
  }

  /** Fine Print: Phoenix finds the clause and Lucky shouts it. It costs no Breath, and nobody can say they have heard it. */
  doFinePrint(actor, partner, s, chosen) {
    for (const m of [actor, partner]) m.usedOnce.add(s.id);
    const voice = actor.id === 'lucky' ? actor : partner;
    const reader = voice === actor ? partner : actor;
    const cl = this.finePrint();
    const target = this.resolveSingle(voice, chosen, 'enemy')[0];
    if (!cl || !target) return;
    this.linesShouted += 1;
    this.clauseWords += cl.words;
    this.emit({ type: 'clause', who: voice.uid, target: target.uid, ids: [cl.id], texts: [cl.text], text: cl.text, stamped: [], words: cl.words, fine: true });
    this.voiced(voice, () => this.applyMove(voice, { ...s, pow: cl.pow * 2, freq: 'NOISE' }, [target], 'sync', { partner: reader }));
    this.riffedThisRound.add(voice.uid);
    this.hook('onClause', voice, { clauses: [cl], live: [cl], words: cl.words, breath: 0, pow: cl.pow, text: cl.text }, []);
  }

  // ---- the 13-step grid (docs/chapters/CH03_DESIGN.md "The 13-step grid") ---------------------------------------

  /**
   * One bar of thirteen. `taps` says which of the five accents the player landed; the first always lands, it is the
   * one, and a missing list is a bar with every accent (AUTO). Each accent that lands is a hit on the target and
   * prints its sound over it: CLANG, SPLAT, BAM, WHIRR, CRASH! With Lean Into It a missed accent still does half.
   * `move.groupHits` releases that many hits per accent on random targets instead (Math Rock: 3, 3, 3, 2, 2).
   * Every accent Sticky lands on something `dampened` sets a crack. Returns { hits, crits, kos, best, landed }.
   */
  playGrid(actor, move, targets, taps, source = 'riff', partner = null) {
    const land = this.normalizeTaps(taps);
    actor.gridRound = this.round;
    const lean = this.hasNode(actor, 'lean_into_it');
    const res = { hits: 0, crits: 0, kos: 0, best: 0, landed: land.filter(Boolean).length };
    const hitMove = { ...move, alwaysHit: true, hits: 1, grid: false };
    this.gridAccents = (this.gridAccents || 0) + res.landed;
    this.actionGrid = (this.actionGrid || 0) + res.landed;
    for (let i = 0; i < GRID_ACCENTS; i++) {
      const landed = land[i];
      const word = GRID_WORDS[i];
      this.emit({ type: 'grid', who: actor.uid, i, word, landed, lean: !landed && lean });
      if (!landed && !lean) continue;
      const n = move.groupHits ? (move.groupHits[i] || 0) : 1;
      for (let k = 0; k < n; k++) {
        const pool = this.targetable('enemy');
        let t = move.groupHits ? (pool.length ? this.rng.pick(pool) : null) : (targets && targets[0]);
        if (t && !this.isAlive(t)) t = null;
        if (!t) break;
        if (k === 0) this.fx(actor, 'accent', move.id, [t], partner ? { i, partner: partner.uid } : { i });
        const r = this.attack(actor, t, hitMove, { source, extraMult: landed ? 1 : LEAN_MULT, grid: { i, landed } });
        if (r.hit) { res.hits++; if (r.crit) res.crits++; if (r.ko) res.kos++; if (r.dmg > res.best) res.best = r.dmg; }
        // His accent, on his beat: a crack in whatever was built for four-four.
        if (landed && actor.traits && actor.traits.grid13 && !move.groupHits) this.addCrack(t);
      }
    }
    // Every accent Sticky lands is one more syllable out of the next volley, three more at most.
    if (actor.traits && actor.traits.grid13) this.volleyAccents = Math.min(3, (this.volleyAccents || 0) + Math.max(0, (res.landed || 0) - 1));
    this.hook('onGrid', actor, { landed: res.landed, taps: land, move: move.id || null });
    return res;
  }

  /** Five accents, the first always landed. `true` or a non-zero number counts as landed. */
  normalizeTaps(taps) {
    const out = [];
    for (let i = 0; i < GRID_ACCENTS; i++) out.push(taps == null ? true : !!(taps[i] && taps[i] !== '0'));
    out[0] = true;
    return out;
  }

  /** Set a crack in a target rated for four-four (`traits.dampened`), five at most. */
  addCrack(t) {
    if (!t || !this.isAlive(t) || !(t.traits && t.traits.dampened) || t.cracks >= MAX_CRACKS) return false;
    t.cracks += 1;
    this.emit({ type: 'crack', who: t.uid, cracks: t.cracks });
    this.hook('onCrack', t, t.cracks);
    return true;
  }

  /** The line under the SETLIST (`{ text, struck }` or null). The HUD redraws on the `setlist` event. */
  setSetlistNote(note) {
    this.setlistNote = note ? { text: String(note.text || ''), struck: !!note.struck } : null;
    this.emit({ type: 'setlist', order: this.getTurnOrder(), note: this.setlistNote });
  }

  /** Which side the floor leans for this round, or null. The slip beside the SETLIST says whose round it is. */
  setLean(side) {
    this.lean = side === 'party' || side === 'enemy' ? side : null;
    this.setSetlistNote(this.lean ? { text: LEAN_NOTES[this.lean] } : null);
  }

  /** What comes off the front of every hit on this target from now on. The slip says the number. */
  setDeductible(target, n) {
    if (!target) return;
    target.deductible = Math.max(0, Math.floor(n));
    this.setSetlistNote(target.deductible ? { text: `DEDUCTIBLE: ${target.deductible}` } : null);
  }

  /**
   * The end of a fight that has one: no SETLIST, and one member's window with one line in it. `move` is a riff row the
   * model plays when it is pressed; the script's `onFinale(m, actor, dealt)` decides what that means. `style: 'swing'` is
   * the first swing of the hubcap guitar (Chapter 7): the picture stays up, and `word` is the sound it makes.
   */
  setFinale({ who = 'lucky', id = 'finale', label, desc = '', move, style = null, word = null } = {}) {
    const c = this.find(who);
    if (!c || !label) { this.warn(`finale: nobody to play "${label}"`); return false; }
    this.finale = { who: c.uid, id, label, desc, move, style, word };
    this.order = [];
    this.emit({ type: 'setlist', order: [] });
    this.emit({ type: 'finale', who: c.uid, label, style });
    return true;
  }

  /**
   * Put a piece of gear in a member's empty slot in the middle of a fight. Its numbers count from the next hit. The save
   * is the map script's business: a battle never writes what anyone wears.
   */
  equipNow(who, id) {
    const c = this.find(who);
    const g = (this.data.equipment || {})[id];
    if (!c || !g || c.equip[g.slot]) { this.warn(`equipNow: ${who} cannot put on ${id}`); return false; }
    c.equip = { ...c.equip, [g.slot]: id };
    for (const [k, n] of Object.entries(g.bonus || {})) if (typeof c[k] === 'number') c[k] += n;
    if (g.freq) c.freq = g.freq;
    this.emit({ type: 'equip', who: c.uid, id, slot: g.slot, name: g.name });
    return true;
  }

  doFinale(actor) {
    const f = this.finale;
    if (!f || f.who !== actor.uid) return false;
    this.finale = null;
    const before = this.dealt;
    this.emit({ type: 'anim', who: actor.uid, key: f.style || 'finale' });
    if (f.word) this.emit({ type: 'word', word: f.word, who: actor.uid, level: 4, scripted: true });
    const targets = this.targetable('enemy').slice(0, 1);
    const res = this.applyMove(actor, { id: f.id, name: f.label, kind: 'riff', alwaysHit: true, ...f.move }, targets, 'finale');
    this.hook('onFinale', actor, this.dealt - before || res.best);
    return true;
  }

  /** Give a member a fight-only command (`{ id, label, desc, input, glow }`), or change the one they have. Null takes it back. */
  setPart(who, part) {
    const c = this.find(who);
    if (!c) return;
    if (!part) { delete this.parts[c.uid]; return; }
    this.parts[c.uid] = { ...(this.parts[c.uid] || {}), ...part };
  }

  /** The part is the script's: what it does, and whether it was right, is in its `onPart(m, actor, part, action)`. */
  doPart(actor, a) {
    const part = this.parts[actor.uid];
    if (!part || part.disabled) return false;
    this.fx(actor, 'cmd', `part_${part.id}`, this.targetable('enemy').map((c) => c.uid));
    this.hook('onPart', actor, part, a);
    return true;
  }

  /** Put up, move or take down one of the two bars on the lip of the stage (`side`: 'left' | 'right'). */
  setStageBar(side, bar) {
    if (!bar) { delete this.stageBars[side]; this.emit({ type: 'stageBar', side, bar: null }); return; }
    const cur = { ...(this.stageBars[side] || {}), ...bar };
    cur.value = Math.max(0, Math.min(cur.max ?? 100, Math.round(cur.value ?? 0)));
    this.stageBars[side] = cur;
    this.emit({ type: 'stageBar', side, bar: { ...cur } });
  }

  doNoise(actor, a) {
    const n = this.moveFor(actor, a.word);
    if (!n || n.kind !== 'noise') { this.warn(`noise: unknown ${a.word}`); return false; }
    if (n.scripted && !a.scripted) return false;
    if (actor.traits.noNoise || hasStatus(actor, 'DEAF')) return false;
    if (!a.scripted && this.toonLevel < n.level) return false;
    this.wordToon = this.toonLevel;
    const cost = n.toonCost ?? n.cost ?? n.level * 25;
    if (!a.scripted) this.setMeter(this.meter - cost, { source: 'noise' });
    this.emit({ type: 'anim', who: actor.uid, key: 'riff' });
    this.emit({ type: 'word', word: n.word || n.id, who: actor.uid, level: n.level });
    this.text(`${actor.name}: ${n.name}!`);
    if (n.id === 'thud' && this.tasteful) this.text('It is a tasteful thud.');
    const targets = this.targetsForMove(actor, n, a.target);
    const hit = this.applyMove(actor, n, targets, 'noise');
    this.wordToon = null;
    if (n.refundOnKo && hit.kos > 0 && !a.scripted) this.refundWord(cost);
    // WHACK: the target goes to the bottom of the SETLIST (if it has not played yet this round).
    if (n.toBottom) for (const t of targets) this.toBottom(t);
    // BZZZZT: what the target announced is cancelled.
    if (n.cancel) for (const t of targets) this.cancelAnnounced(t, actor);
    // HEX: the buff it was leaning on comes off and turns on it. With nothing to turn it is a short one.
    if (n.hex) for (const t of targets) {
      if (t.ko) continue;
      const took = strongestBuff(t);
      if (took) {
        removeStatus(t, took);
        this.emit({ type: 'status', target: t.uid, status: took, on: false });
        this.text(`${STATUS[took].name}: spelled backwards.`);
      }
      this.inflict(t, 'HEXED', took ? n.hex : 1);
    }
    if (n.uiTear) this.emit({ type: 'uiTear', level: n.uiTear });
    // KRRRRAAANNNGGGGG: everybody's AMP is back where it belongs.
    if (n.bandAmp) for (const m of this.living('party')) this.changeAmp(m, n.bandAmp === 'max' ? m.maxAmp : n.bandAmp);
    return true;
  }

  /**
   * POP!: a word that finishes somebody costs nothing. The level it was paid with is put back. It was never really gone,
   * so nothing that waits for the band to reach a level (`onToon`, the tips) hears about it again. On the last enemy the
   * fight is already over: the meter that is carried into the next one is right, and nothing is printed after the win.
   */
  refundWord(cost) {
    const before = this.meter;
    this.meter = Math.max(before, Math.min(this.meterCap, before + cost));
    this.toonFired = Math.max(this.toonFired, this.toonLevel);
    if (this.ended || this.meter === before) return;
    this.emit({ type: 'meter', value: this.meter, level: this.toonLevel, delta: this.meter - before, source: 'noise' });
    this.text('Popped. The Punk comes back.');
  }

  /** Moves a combatant who has not acted yet to the end of this round's SETLIST. */
  toBottom(t) {
    const i = this.order.indexOf(t && t.uid);
    if (i <= this.turnIndex || i === this.order.length - 1) return;
    this.order.splice(i, 1);
    this.order.push(t.uid);
    this.emit({ type: 'setlist', order: this.getTurnOrder() });
  }

  doItem(actor, a) {
    const it = (this.data.items || {})[a.item];
    const entry = this.inventory.find((e) => e.id === a.item);
    if (!it || !it.effect || !entry || entry.qty <= 0) { this.warn(`item: cannot use ${a.item}`); return false; }
    if (it.mapOnly || (it.oncePerFight && this.usedOnce.includes(a.item))) return false;
    const eff = it.effect;
    let targets;
    if (eff.dismiss) targets = this.resolveItemTarget(a.target, this.itemTargets(a.item));
    else if (eff.ampAll || eff.statusAll || eff.hpPctAll || eff.hush) targets = this.living('party');
    else if (eff.revive) targets = this.resolveItemTarget(a.target, this.fallen());
    else targets = this.resolveItemTarget(a.target, this.living('party'));
    if (!targets.length) return false;
    // Baker's Dozen: the band's thirteenth item, and every thirteenth after it, is not used up.
    const count = (Number(this.vars.itemsUsed) || 0) + 1;
    this.vars.itemsUsed = count;
    const kept = count % BAKERS_DOZEN === 0 && this.party().some((c) => this.hasNode(c, 'bakers_dozen'));
    // One Drop: the bottle is never used up (`keeps`), and it is one drop a fight.
    if (it.oncePerFight) this.usedOnce.push(a.item);
    if (!kept && !it.keeps) { entry.qty -= 1; this.itemsUsed.push(a.item); }
    this.emit({ type: 'sfx', name: 'item' });
    this.text(`${actor.name} uses ${it.name}.`);
    this.fx(actor, 'item', a.item, targets);
    // The Lint Strip: letters go out, in a room with a word.
    if (eff.hush && this.noise) this.addNoise(-eff.hush, 'item');
    if (kept) this.text(`A baker's dozen. The ${it.name} is still there.`);
    // The Transfer: whoever it is shown to leaves. Full XP, no money (walkAway).
    // `follow`: who goes with them (the trainee does not stay to write a ticket alone).
    if (eff.dismiss) {
      for (const t of targets) this.walkAway(t, { pay: 0, line: eff.line ? eff.line.replaceAll('{name}', t.name) : `${t.name} reads it. ${t.name} leaves.` });
      if (!this.ended) for (const t of this.living('enemy').filter((e) => (eff.follow || []).includes(e.id))) this.walkAway(t, { pay: 0, line: `${t.name} follows.` });
      return true;
    }
    for (const t of targets) {
      if (eff.revive && t.ko) this.revive(t, Math.floor((t.maxHp * eff.revive) / 100));
      if (eff.hp) this.healHp(t, eff.hp);
      // The Quantum Brisket: a share of their own max HP.
      if (eff.hpPct) this.healHp(t, Math.floor((t.maxHp * eff.hpPct) / 100));
      // Challah: everyone heals a share of their max HP.
      if (eff.hpPctAll) this.healHp(t, Math.floor((t.maxHp * eff.hpPctAll) / 100));
      if (eff.amp) this.changeAmp(t, eff.amp);
      if (eff.ampAll) this.changeAmp(t, eff.ampAll === 'max' ? t.maxAmp : eff.ampAll);
      for (const id of eff.cure || []) this.cure(t, id);
      if (eff.statusAll) this.inflict(t, eff.statusAll.id, eff.statusAll.turns);
      if (eff.status) this.inflict(t, eff.status.id, eff.status.turns);
      // The Felt Pick: their next riff in this fight lights no letters.
      if (eff.silentNext) t.silentNext = true;
    }
    return true;
  }

  resolveItemTarget(target, pool) {
    if (target) { const t = this.find(target); if (t && pool.includes(t)) return [t]; }
    return pool.length ? [pool[0]] : [];
  }

  doTune(actor) {
    actor.tuning = true;
    this.changeAmp(actor, 4);
    // A pinned OUT OF TUNE stays, and says why after the tuning.
    const pinned = pinnedReason(actor, 'OUT_OF_TUNE');
    if (!pinned) this.cure(actor, 'OUT_OF_TUNE');
    this.emit({ type: 'anim', who: actor.uid, key: 'tune' });
    this.fx(actor, 'cmd', 'tune');
    this.text(`${actor.name} tunes up.`);
    if (pinned) this.cure(actor, 'OUT_OF_TUNE');
    return true;
  }

  /**
   * Cure one status. A pinned one (a status no cure reaches) stays, and says why when it has a line.
   * Returns true when the status came off.
   */
  cure(target, id) {
    const pinned = pinnedReason(target, id);
    if (pinned) { if (typeof pinned === 'string') this.text(pinned); return false; }
    if (!removeStatus(target, id)) return false;
    this.emit({ type: 'status', target: target.uid, status: id, on: false });
    return true;
  }

  /** Put a status on a member that no cure reaches and no round counts down (Diego's OUT OF TUNE, in the Library set). */
  pin(target, id, reason = true) {
    const sid = statusId(id);
    if (!sid || !target) return false;
    applyStatus(target, sid, 0);
    const entry = target.status.find((x) => x.id === sid);
    if (!entry) return false;
    entry.pinned = reason || true;
    this.emit({ type: 'status', target: target.uid, status: sid, on: true });
    return true;
  }

  /** Take a pinned status off again: only the script that put it there does. */
  unpin(target, id) {
    if (!target || !removeStatus(target, id, { force: true })) return false;
    this.emit({ type: 'status', target: target.uid, status: id, on: false });
    return true;
  }

  // ---- TALK ------------------------------------------------------------------------------------------------------

  /**
   * TALK: `{ cmd: 'talk', target, handle }`. A handle that fits what the enemy is saying lowers its bar by the state's
   * number, plays the member's line and moves the enemy on; a miss raises the bar by 10 and the enemy answers. At
   * zero the enemy walks away, or its script ends the fight. `handle: 'complex_starch'` plays Complex Starch.
   * It costs nothing, it is silent and it ends the turn.
   */
  doTalk(actor, a) {
    if (!this.hasTalk(actor)) { this.warn(`talk: ${actor.id} cannot talk`); return false; }
    const t = this.find(a.target);
    if (!t || t.side !== 'enemy' || !this.isAlive(t) || hasFlag(t, 'untargetable')) return false;
    if (a.handle === 'complex_starch') return this.doStarch(actor, t);
    const why = this.talkReason(actor, t);
    if (why) { this.text(why); return false; }
    const st = this.talkState(t);
    const fin = t.talk.finish;
    const finishing = !!fin && a.handle === fin.id && t.bar.value <= fin.at;
    const h = finishing ? { ...fin, fit: true } : (st.handles || []).find((x) => x.id === a.handle);
    if (!h) { this.warn(`talk: no handle ${a.handle}`); return false; }
    this.emit({ type: 'anim', who: actor.uid, key: 'talk' });
    this.fx(actor, 'cmd', 'talk', [t]);
    if (h.line) this.say(actor.id, h.line, h.portrait ? { portrait: h.portrait } : {});
    // A handle the fight's script owns (`"scripted": true`): the bar does not move and what it means is the script's.
    if (h.scripted) {
      this.emit({ type: 'talk', who: actor.uid, target: t.uid, handle: h.id, fit: true, state: st.id || null, scripted: true });
      this.hook('onTalk', actor, t, { fit: true, handle: h.id, finishing: false, scripted: true });
      return true;
    }
    if (h.fit) {
      t.talk.misses = 0;
      const drop = finishing ? t.bar.value : (h.drop ?? st.drop ?? 30);
      this.emit({ type: 'talk', who: actor.uid, target: t.uid, handle: h.id, fit: true, state: st.id || null });
      t.talk.state = (t.talk.state + 1) % t.talk.states.length;
      this.hook('onTalk', actor, t, { fit: true, handle: h.id, finishing });
      this.changeBar(t, -drop, { by: actor, source: 'talk' });
    } else {
      t.talk.misses += 1;
      this.emit({ type: 'talk', who: actor.uid, target: t.uid, handle: h.id, fit: false, state: st.id || null });
      if (h.answer) this.emit({ type: 'bubble', who: t.uid, text: h.answer, answer: true });
      this.hook('onTalk', actor, t, { fit: false, handle: h.id, finishing: false });
      this.changeBar(t, TALK_MISS, { by: actor, source: 'talk' });
    }
    return true;
  }

  /** Complex Starch: an ordinary enemy below half HP walks away. Full XP, no money. */
  doStarch(actor, t) {
    const r = this.moveFor(actor, 'complex_starch');
    const why = this.starchReason(actor, t);
    if (!r || why) { if (why) this.text(why); return false; }
    this.changeAmp(actor, -this.riffCost(actor, r));
    this.emit({ type: 'anim', who: actor.uid, key: 'talk' });
    this.text(`${actor.name}: ${r.name}!`);
    this.fx(actor, 'move', r.id, [t]);
    if (r.line) this.say(actor.id, r.line);
    this.walkAway(t, { pay: 0, line: `${t.name} thinks about it. It leaves.` });
    return true;
  }

  /**
   * An enemy leaves because somebody talked to it. Full XP, and `pay` times its money (nothing, unless it is a person
   * and Diego meant it). The `onLeave(m, who, 'walk')` hook runs before the end check.
   */
  walkAway(c, { pay = 0, line = null } = {}) {
    if (!c || !this.isAlive(c)) return false;
    this.clearLock(c);
    c.walked = { pay };
    c.fled = true;
    this.emit({ type: 'leave', who: c.uid, how: 'walk' });
    this.text(line || (c.talk && c.talk.leave) || `${c.name} walks away.`);
    if (c.talk && c.talk.flag) this.flags[c.talk.flag] = true;
    this.hook('onLeave', c.uid, 'walk');
    this.checkEnd();
    return true;
  }

  // ---- bars ------------------------------------------------------------------------------------------------------

  /**
   * Move an enemy's bar. It cannot rise while it is held (Hold Space on the Great Tuber) unless `force` is passed.
   * At `win` or `lose` the script's `onBarWin` / `onBarLose` decides; with no script, a bar talked to zero walks the
   * enemy away and a bar that fills loses the fight.
   */
  changeBar(target, delta, { force = false, source = '', by = null } = {}) {
    const b = target && target.bar;
    if (!b || !delta || target.barDone) return 0;
    if (delta > 0 && b.held > 0 && !force) return 0;
    const before = b.value;
    b.value = Math.max(0, Math.min(b.max, Math.round(b.value + delta)));
    if (b.value === before) return 0;
    this.emit({ type: 'bar', who: target.uid, id: b.id, value: b.value, max: b.max, delta: b.value - before, source });
    if (b.value <= b.win) this.barDone(target, 'win', by);
    else if (b.lose !== null && b.value >= b.lose) this.barDone(target, 'lose', by);
    return b.value - before;
  }

  barDone(target, how, by = null) {
    if (target.barDone) return;
    target.barDone = how;
    const name = how === 'win' ? 'onBarWin' : 'onBarLose';
    if (typeof this.script[name] === 'function') { this.hook(name, target, by); return; }
    if (how === 'lose') { this.finish('lose'); return; }
    // A person who is talked down pays half again (Sincerity). What grew pays nothing.
    const person = target.talk && target.talk.tag === 'person';
    this.walkAway(target, { pay: person ? 1.5 : 0 });
  }

  // ---- BAJONKA ---------------------------------------------------------------------------------------------------

  /**
   * BAJONKA: `{ cmd: 'bajonka', target }`. The question, the lights go out, THUD in the dark, and the lights come up
   * on the result: a 32 px enemy that is not the last one standing is stacked (it has fallen, for every hook and for
   * the rewards), and anything bigger, any boss and the last one standing is served and READING. It costs Lucky's
   * turn and one page, and the page has to be initialed at a save point before she comes again. The scene plays
   * the dark; nothing here names her as an actor.
   */
  doBajonka(actor, a) {
    const st = this.bajonkaState(actor);
    if (!st) { this.warn(`bajonka: ${actor.id} has no legend`); return false; }
    if (!st.ready) { this.text(st.reason); return false; }
    const t = this.find(a.target);
    if (!t || t.side !== 'enemy' || !this.isAlive(t) || hasFlag(t, 'untargetable')) return false;
    const f = this.bajonkaFate(t);
    if (f.gray) { this.text(f.gray); return false; }
    const def = t.data || {};
    const fill = (line) => String(line).replace('{name}', t.name);
    this.text(this.quiet ? BAJONKA_LINES.mouthed : BAJONKA_LINES.call);
    // A target with a voice asks. One with none (`"dog": false`) looks at the wings and gets the "?".
    const question = def.dog === false ? null : (def.dog || BAJONKA_LINES.question);
    // A room full of readers asks in small type (`dogSmall`: THE READING ROOM).
    this.emit({ type: 'bajonka', who: actor.uid, target: t.uid, fate: f.fate, question, small: !!def.dogSmall });
    if (f.fate === 'stack') {
      t.stacked = true;
      t.hp = 0;
      this.handleZero(t, { stacked: fill(def.stacked || BAJONKA_LINES.stacked) });
    } else {
      this.inflict(t, 'READING', 1);
      this.emit({ type: 'serve', who: t.uid });
      this.text(fill(def.served || BAJONKA_LINES.served));
    }
    if (this.noise && !this.noise.stage) this.text(BAJONKA_LINES.quiet);
    this.say('narrator', BAJONKA_LINES.page);
    // One page: the agreement is a page longer, the log remembers who (a star if it was served), and the new page
    // has to be initialed before she comes again.
    this.vars.bajonkaPages = (this.vars.bajonkaPages || 0) + 1;
    this.vars.bajonkaLog = [this.vars.bajonkaLog, `${t.id}${f.fate === 'serve' ? '*' : ''}`].filter(Boolean).join(',');
    this.flags.bajonkaPageDue = true;
    const phoenix = this.find('phoenix');
    if (!this.flags.bajonkaUsed && phoenix && this.isAlive(phoenix)) {
      // The first call, once. It waits for a fight Phoenix is standing in.
      this.flags.bajonkaUsed = true;
      this.say('phoenix', 'My brain thinks we did not see that.', { portrait: 'phoenix_deadpan' });
      this.say('lucky', 'Nobody did.');
    }
    this.hook('onBajonka', t, f.fate);
    return true;
  }

  doBail(actor) {
    if (this.noFlee) { this.text(this.bailReason); return false; }
    const party = this.living('party');
    const avg = Math.floor(party.reduce((s, c) => s + this.eff(c).spd, 0) / Math.max(1, party.length));
    const maxE = Math.max(0, ...this.living('enemy').map((c) => this.eff(c).spd));
    const pct = F.fleeChance(avg, maxE);
    if (this.rng.chance(pct)) {
      this.emit({ type: 'sfx', name: 'flee' });
      this.text('The band bails!');
      this.fx(actor, 'cmd', 'bail');
      this.finish('flee');
    } else {
      this.fx(actor, 'cmd', 'bail_fail');
      this.text("Couldn't bail!");
    }
    return true;
  }

  doSkill(actor, a) {
    const move = this.moveFor(actor, a.skill);
    if (!move) { this.warn(`skill: unknown ${a.skill}`); return false; }
    let targets = (a.target || []).map((u) => this.find(u)).filter((t) => t && this.isAlive(t));
    if (!targets.length) targets = AI.resolveTargets(this, actor, a.mode || move.target || 'random', move);
    if (!targets.length && move.target !== 'self') return false;
    // COWARD, SIR: whatever it was going to do to somebody, it does to Phoenix.
    if (hasStatus(actor, 'COWARD') && move.pow) {
      const px = this.living('party').find((c) => c.id === 'phoenix' && !hasFlag(c, 'untargetable'));
      if (px) targets = [px];
    }
    // A telegraphed skill spends this turn taking aim: the shot (`telegraph` names it) comes on the next one.
    if (move.telegraph && !a.locked) return this.setLock(actor, targets[0], move);
    // A reach (the button): this turn announces it, and the SETLIST shows what fires on the next one.
    if (move.reach && !a.reached) return this.announceReach(actor, move);
    // HUSHED (the SHHHH cover): a NOISE move does not come out, and the turn is spent on it.
    if (actor.side === 'enemy' && move.freq === 'NOISE' && hasStatus(actor, 'HUSHED')) {
      if (a.locked) this.breakLock(actor, { silent: true });
      this.text(`${actor.name}: ${move.name || a.skill}. Nothing comes out.`);
      return true;
    }
    // WAH: it swings at where the note was.
    if (actor.side === 'enemy' && (move.pow || move.fixed) && hasStatus(actor, 'WAH')) {
      removeStatus(actor, 'WAH');
      this.emit({ type: 'status', target: actor.uid, status: 'WAH', on: false });
      if (a.locked) this.clearLock(actor);
      this.emit({ type: 'anim', who: actor.uid, key: move.anim || 'attack' });
      this.text(`${actor.name}: ${move.name || a.skill}. It swings at where the note was.`);
      for (const t of targets) this.emit({ type: 'damage', target: t.uid, amount: 0, miss: true, crit: false, source: 'skill' });
      this.emit({ type: 'sfx', name: 'miss' });
      return true;
    }
    this.emit({ type: 'anim', who: actor.uid, key: move.anim || (actor.side === 'party' ? 'riff' : 'attack') });
    if (move.dodge === 'offgrid' && !this.volleyKnocker()) this.text('Nobody is counting thirteen.');
    if (move.text) this.text(move.text.replace('{target}', targets.length === 1 ? targets[0].name : 'the band'));
    else this.text(`${actor.name}: ${move.name || a.skill}!`);
    if (move.word) this.emit({ type: 'word', word: move.word, who: actor.uid, level: 2, scripted: true });
    if (move.moneyLoss && actor.side === 'enemy') {
      const lost = Math.min(move.moneyLoss, Math.max(0, this.money - this.moneySpent));
      // What it takes, it holds: an enemy with `traits.holds` gives it back when it falls (the Late Fee).
      if (lost > 0) { this.moneySpent += lost; this.moneyTaken = (this.moneyTaken || 0) + lost; actor.held = (actor.held || 0) + lost; this.text(`It takes $${lost}.`); }
    }
    // A move that takes it off the stage (a Floor Unit's Return to Dock). It pays what it would have paid falling.
    if (move.leave && actor.side === 'enemy') { this.fx(actor, 'move', move.id); this.leave(actor, 'leave'); return true; }
    if (move.calls) {
      // See Also: it calls one of its own, while fewer than `max` it called are standing.
      this.fx(actor, 'move', move.id);
      const called = this.living('enemy').filter((c) => c.calledBy === actor.uid).length;
      if (called < (move.max || 1)) {
        const c = this.spawn(move.calls);
        c.calledBy = actor.uid;
        if (move.callLine) this.text(String(move.callLine).replace('{name}', c.name));
      } else this.text(`Nothing answers.`);
      return true;
    }
    const fired = a.locked ? actor.lock : null;
    if (fired) this.clearLock(actor); // the shot is away: the reticle comes off before the damage lands
    if (move.volley) { this.throwVolley(actor, move, a); return true; }
    // A move with a dodge: the scene judged one press a hit and passes them in. Nothing is rolled.
    this.dodgeQueue = move.dodge ? { list: [].concat(a.dodges || []), i: 0 } : null;
    // Pack Hunt: it hits harder for every other one of its kind still standing.
    const kin = move.powPerKin ? this.living(actor.side).filter((c) => c !== actor && c.id === actor.id).length : 0;
    // Reading: it hits harder for every letter of the room's word that is lit.
    const lit = move.powPerLetter && this.noise ? this.noise.letters : 0;
    this.applyMove(actor, kin || lit ? { ...move, pow: (move.pow || 0) + (move.powPerKin || 0) * kin + (move.powPerLetter || 0) * lit } : move, targets, 'skill');
    this.dodgeQueue = null;
    // An enemy can send somebody to the bottom of the SETLIST too (the Exit Sign's This Way).
    if (move.toBottom) for (const t of targets) this.toBottom(t);
    // A move that works on its own bar (the Great Tuber's Spiral: it talks itself back up). A held bar does not rise.
    if (move.bar && actor.bar) this.changeBar(actor, move.bar, { source: move.id || 'skill' });
    for (const id of move.clearSelf || []) if (removeStatus(actor, id)) this.emit({ type: 'status', target: actor.uid, status: id, on: false });
    return true;
  }

  // ---- Time Signature Change (docs/PROGRESSION.md, Phoenix, BRAIN, tier 2) -----------------------------------

  /** Who has not had their turn yet this round, in SETLIST order. */
  upNext() {
    return this.order.slice(this.turnIndex + 1).map((u) => this.find(u)).filter((c) => c && this.isAlive(c) && !c.acted);
  }

  /** The two names to swap: the pair asked for if both are still to come, else the next enemy and the last ally. */
  swapPair(pair) {
    const next = this.upNext();
    if (Array.isArray(pair) && pair.length === 2) {
      const [a, b] = pair.map((u) => next.find((c) => c.uid === u));
      return a && b && a !== b ? [a.uid, b.uid] : null;
    }
    const foe = next.find((c) => c.side === 'enemy');
    const friend = [...next].reverse().find((c) => c.side === 'party');
    if (foe && friend && next.indexOf(friend) > next.indexOf(foe)) return [foe.uid, friend.uid];
    return next.length >= 2 ? [next[0].uid, next[next.length - 1].uid] : null;
  }

  /** Two names on this round's SETLIST trade places. */
  swapOrder(a, b) {
    const i = this.order.indexOf(a);
    const j = this.order.indexOf(b);
    if (i <= this.turnIndex || j <= this.turnIndex || i === j) return false;
    [this.order[i], this.order[j]] = [this.order[j], this.order[i]];
    this.emit({ type: 'setlist', order: this.getTurnOrder() });
    const A = this.find(a); const B = this.find(b);
    this.text(`${A.name} and ${B.name} trade places.`);
    return true;
  }

  // ---- dodges and volleys (docs/chapters/CH04_DESIGN.md "Dodges", "Volleys and syllables") --------------------

  /** A member who is TUNING, STUCK or DAZED cannot dodge. */
  canDodge(c) {
    return !!c && c.side === 'party' && this.isAlive(c) && !c.tuning && !hasStatus(c, 'STUCK') && !hasStatus(c, 'DAZED');
  }

  /** Who on the band's side knocks syllables out of the air: a standing member on the 13-step grid (Sticky). */
  volleyKnocker() {
    return this.living('party').find((c) => c.traits && c.traits.grid13 && !hasStatus(c, 'HIDING')) || null;
  }

  /**
   * What an enemy's move is about to throw, so the scene can ask for a press a hit before the model acts. It fixes
   * the action's targets (and a volley's throws) so that `act` does exactly what was shown. Returns null for a move
   * with no dodge, else `{ grid, hits: [{ target, can, word }] }`, one entry a hit in the order they land.
   */
  dodgePlan(uid, a) {
    const actor = this.find(uid);
    const move = actor && a && a.cmd === 'skill' ? this.moveFor(actor, a.skill) : null;
    if (!move || !move.dodge || (move.telegraph && !a.locked)) return null;
    if (move.volley) {
      if (!a.volley) a.volley = this.planVolley(actor, move);
      return { grid: move.dodge, volley: true, knocked: a.volley.knocked, hits: a.volley.throws.map((t) => ({ target: t.target, can: this.canDodge(this.find(t.target)), word: t.word })) };
    }
    let targets = (a.target || []).map((u) => this.find(u)).filter((t) => t && this.isAlive(t));
    if (!targets.length) targets = AI.resolveTargets(this, actor, a.mode || move.target || 'random', move);
    a.target = targets.map((t) => t.uid);
    const hits = [];
    // Off the grid needs a drummer in thirteen standing: with nobody counting it, there is nothing to stand on.
    const floor = move.dodge !== 'offgrid' || !!this.volleyKnocker();
    for (const t of targets) if (t.side === 'party' && (move.pow || move.fixed)) for (let h = 0; h < (move.hits || 1); h++) hits.push({ target: t.uid, can: floor && this.canDodge(t), word: move.word || null });
    return { grid: move.dodge, hits };
  }

  /** Decide a volley: how many syllables Sticky takes out of it, and who each of the rest is thrown at. */
  planVolley(actor, move) {
    const v = move.volley;
    const knocker = this.volleyKnocker();
    const knocked = knocker ? Math.min(v.count, 1 + Math.min(3, this.volleyAccents || 0)) : 0;
    const words = [].concat(v.words || ['bip']);
    const throws = [];
    for (let i = 0; i < v.count - knocked; i++) {
      const pool = this.living('party').filter((c) => !hasStatus(c, 'HIDING') && !hasFlag(c, 'untargetable'));
      if (!pool.length) break;
      throws.push({ target: this.rng.pick(pool).uid, word: words[i % words.length] });
    }
    return { knocked, by: knocker ? knocker.uid : null, throws };
  }

  /** Throw a volley: one event the scene plays as a single sequence, then each syllable lands or goes past. */
  throwVolley(actor, move, a) {
    const plan = a.volley || this.planVolley(actor, move);
    const dodges = [].concat(a.dodges || []);
    this.volleyAccents = 0;
    const throws = plan.throws.map((t, i) => {
      const target = this.find(t.target);
      return { ...t, dodged: !!dodges[i] && this.canDodge(target) };
    });
    this.emit({ type: 'volley', who: actor.uid, knocked: plan.knocked, by: plan.by, grid: move.dodge || null, throws });
    if (plan.knocked) {
      const words = [].concat(move.volley.words || ['bip']);
      const gone = String(words[(plan.throws.length) % words.length] || 'bip').toUpperCase();
      this.text(plan.knocked === 1 ? `CLANG. One ${gone} leaves the air.` : `CLANG. ${plan.knocked} syllables leave the air.`);
    }
    const hit = { ...move.volley, id: move.id, name: move.name, alwaysHit: true, status: move.status, noCrit: true };
    let landed = 0;
    for (const t of throws) {
      const target = this.find(t.target);
      if (!target || !this.isAlive(target)) continue;
      if (t.dodged) {
        this.emit({ type: 'damage', target: target.uid, amount: 0, miss: true, crit: false, source: 'skill', dodged: true });
        this.actionStats.misses += 1;
        continue;
      }
      const r = this.attack(actor, target, hit, { source: 'skill' });
      if (r.hit) landed += 1;
    }
    if (throws.length && !landed) this.text(move.dodgeText || 'Every syllable goes past.');
    this.hook('onVolley', actor, { thrown: throws.length, landed, knocked: plan.knocked });
    return { thrown: throws.length, landed };
  }

  // ---- quantized schedules, reaches, BZZZZT (docs/chapters/CH04_DESIGN.md "Quantized, four ahead", "BZZZZT") -------

  /** A skill's name as the SETLIST prints it. */
  moveName(actor, id) {
    const m = id ? this.moveFor(actor, id) : null;
    return (m && m.name) || id || '...';
  }

  /**
   * The next `n` things an enemy will do, in order: a cut a script put first (red), a reach waiting to fire, then
   * its schedule from where it is, with the steps BZZZZT struck through. `model.planFor(enemy, 4)` is this.
   */
  planAhead(enemy, n = 4) {
    const out = [];
    if (!enemy) return out;
    if (enemy.cut) out.push({ skill: null, name: enemy.cut.name, red: true });
    if (enemy.reach) out.push({ skill: enemy.reach.fire, name: this.moveName(enemy, enemy.reach.fire), reach: true });
    const sched = enemy.schedule || [];
    for (let i = 0; sched.length && out.length < n; i++) {
      const at = enemy.step + i;
      const skill = sched[at % sched.length];
      out.push({ skill, name: this.moveName(enemy, skill), struck: enemy.struck.includes(at), at });
    }
    return out.slice(0, n);
  }

  /** Tell the HUD what an enemy has announced (`{ type: 'schedule', who, moves }`; empty when nothing is). */
  emitSchedule(enemy) {
    if (!enemy) return;
    this.emit({ type: 'schedule', who: enemy.uid, moves: this.isAlive(enemy) ? this.planAhead(enemy, enemy.schedule ? 4 : 1) : [] });
  }

  /** Has this enemy announced something BZZZZT can cancel: a lock, a reach, or a step on its schedule? */
  announced(e) {
    return !!(e && this.isAlive(e) && (e.lock || e.reach || (e.schedule && e.schedule.length)));
  }

  /** The schedule's next step. A struck step is a turn with nothing in it; the step after comes on time. */
  takeStep(actor) {
    const at = actor.step;
    actor.step += 1;
    const skill = actor.schedule[at % actor.schedule.length];
    const k = actor.struck.indexOf(at);
    if (k >= 0) {
      actor.struck.splice(k, 1);
      this.emitSchedule(actor);
      return { cmd: 'wait', line: `{name}'s next step is struck through.`, struck: true, step: at };
    }
    const move = this.moveFor(actor, skill);
    const out = { cmd: 'skill', skill, step: at };
    // CALIBRATED: the next calibrated move goes to whoever has done the most damage this fight.
    if (move && move.calibrated && hasStatus(actor, 'CALIBRATED')) {
      const pool = this.living('party').filter((c) => !hasStatus(c, 'HIDING') && !hasFlag(c, 'untargetable'));
      if (pool.length) {
        const top = pool.reduce((b, c) => ((this.dmgBy[c.uid] || 0) > (this.dmgBy[b.uid] || 0) ? c : b), pool[0]);
        out.target = [top.uid];
      }
      removeStatus(actor, 'CALIBRATED');
      this.emit({ type: 'status', target: actor.uid, status: 'CALIBRATED', on: false });
    }
    this.emitSchedule(actor);
    return out;
  }

  /** A lost turn (STUCK, DAZED, READING) is a step skipped: the schedule does not slip. */
  skipStep(actor) {
    actor.step += 1;
    actor.struck = actor.struck.filter((s) => s >= actor.step);
    this.emitSchedule(actor);
  }

  /** Cross out the next step on a quantized schedule. */
  strikeStep(actor) {
    if (!actor || !actor.schedule || !actor.schedule.length) return false;
    let at = actor.step;
    while (actor.struck.includes(at)) at += 1;
    actor.struck.push(at);
    this.text(`${this.moveName(actor, actor.schedule[at % actor.schedule.length])} is struck through.`);
    this.emitSchedule(actor);
    return true;
  }

  /** This turn announces a reach; the move it names (`fire`) comes on the enemy's next turn. */
  announceReach(actor, move) {
    actor.reach = { fire: move.fire || move.id, round: this.round, from: move.id };
    this.emit({ type: 'anim', who: actor.uid, key: move.anim || 'attack' });
    this.text(move.text ? move.text.replace('{name}', actor.name) : `${actor.name} reaches.`);
    this.fx(actor, 'move', move.id);
    this.emitSchedule(actor);
    this.hook('onReach', actor, move);
    return true;
  }

  /** Take back an announced reach. Returns false if there was none. */
  withdrawReach(actor, line = null) {
    if (!actor || !actor.reach) return false;
    actor.reach = null;
    if (line) this.text(line.replace('{name}', actor.name));
    this.emitSchedule(actor);
    return true;
  }

  /** BZZZZT on one enemy: a lock is broken, else a reach withdrawn, else the next step struck through. */
  cancelAnnounced(t, by = null) {
    if (!t || !this.isAlive(t)) return null;
    let kind = null;
    if (t.lock) { this.breakLock(t); kind = 'lock'; }
    else if (t.reach) { this.withdrawReach(t); kind = 'reach'; }
    else if (this.strikeStep(t)) kind = 'step';
    if (!kind) this.text('Nothing to cancel.');
    this.hook('onCancel', t, { kind, by });
    return kind;
  }

  /** Light up to three X lamps on the judges' table. */
  setStrikes(n) {
    this.strikes = Math.max(0, Math.min(3, Math.floor(n)));
    this.emit({ type: 'strike', n: this.strikes });
    return this.strikes;
  }

  // ---- telegraphed skills (TARGETED) -------------------------------------------------------------

  /** An enemy takes aim: TARGETED goes on the member, and the enemy's next turn is the shot. */
  setLock(actor, target, move) {
    if (!target) return false;
    actor.lock = { target: target.uid, fire: move.telegraph, skill: move.id };
    this.emit({ type: 'anim', who: actor.uid, key: move.anim || 'lock' });
    this.text(move.text ? move.text.replace('{target}', target.name) : `${actor.name} locks on to ${target.name}.`);
    this.fx(actor, 'move', move.id, [target]);
    if (move.selfStatus) this.inflict(actor, move.selfStatus.id, move.selfStatus.turns);
    if (!hasStatus(target, 'TARGETED')) { applyStatus(target, 'TARGETED'); this.emit({ type: 'status', target: target.uid, status: 'TARGETED', on: true, quiet: true }); }
    this.emit({ type: 'lock', who: actor.uid, target: target.uid });
    this.emit({ type: 'sfx', name: 'lock_on' });
    return true;
  }

  /** Drop an enemy's lock without comment (the shot fired, the target went down, the enemy went down). */
  clearLock(actor) {
    const lock = actor && actor.lock;
    if (!lock) return null;
    actor.lock = null;
    const t = this.find(lock.target);
    const stillLocked = this.enemies().some((e) => e !== actor && e.lock && e.lock.target === lock.target && this.isAlive(e));
    if (t && !stillLocked && removeStatus(t, 'TARGETED')) this.emit({ type: 'status', target: t.uid, status: 'TARGETED', on: false });
    if (removeStatus(actor, 'BURROWED')) this.emit({ type: 'status', target: actor.uid, status: 'BURROWED', on: false });
    this.emit({ type: 'lockBreak', who: actor.uid, target: lock.target });
    return lock;
  }

  /**
   * A lock breaks: the enemy was DAZED or STUNNED, or a timed action hit it on the crash. It has lost its turn's
   * work and `lostLock` is set for its AI (the Riot Drone answers with Bump).
   */
  breakLock(actor, { silent = false } = {}) {
    const lock = this.clearLock(actor);
    if (!lock) return false;
    if (!silent) {
      actor.lostLock = true;
      this.text(`${actor.name} loses its lock.`);
      this.hook('onLockBreak', actor, lock);
    }
    return true;
  }

  /**
   * End HIDING and CONFUSED on a party member (a scripted rally). Returns true when there was anything to end.
   * @param {string} id
   */
  rally(id) {
    const c = this.find(id);
    if (!c) return false;
    let any = false;
    for (const sid of ['HIDING', 'CONFUSED']) {
      if (removeStatus(c, sid)) { any = true; this.emit({ type: 'status', target: c.uid, status: sid, on: false }); }
    }
    if (any) { this.emit({ type: 'rally', who: c.uid }); this.checkEnd(); }
    return any;
  }

  targetsForMove(actor, move, chosen) {
    const mode = move.target || 'enemy';
    if (mode === 'self') return [actor];
    if (mode === 'party') return this.living('party');
    if (mode === 'allEnemies' || mode === 'all') return this.targetable('enemy');
    if (mode === 'ally') {
      if (chosen) { const t = this.find(chosen); if (t && this.isAlive(t) && (t.side === 'party' || this.allyTargets().includes(t))) return [t]; }
      return [actor];
    }
    if (mode === 'fallen') {
      const down = this.fallen();
      if (chosen) { const t = this.find(chosen); if (t && down.includes(t)) return [t]; }
      return down.slice(0, 1);
    }
    if (mode === 'randomAny' || mode === 'highestAtk' || mode === 'lowestHp' || mode === 'notRyan') return AI.resolveTargets(this, actor, mode, move);
    return this.resolveSingle(actor, chosen, 'enemy');
  }

  /**
   * Apply a move (strum / riff / sync / noise / enemy skill) to targets. Returns { hits, crits, kos }.
   */
  applyMove(actor, move, targets, source, { timing = null, partner = null } = {}) {
    const res = { hits: 0, crits: 0, kos: 0, best: 0 };
    const isParty = actor.side === 'party';
    const hits = move.hits || 1;
    // The finale is staged by the scene (showFinale). A Sync says who it is played with.
    if (source === 'strum') this.fx(actor, 'strum', actor.id, targets);
    else if (source !== 'finale') this.fxPair(actor, partner, move, targets);
    if (move.selfStatus) this.inflict(actor, move.selfStatus.id, move.selfStatus.turns);
    if (move.otherStatus) {
      const o = this.find(move.otherStatus.who);
      if (o && this.isAlive(o)) this.inflict(o, move.otherStatus.id, move.otherStatus.turns);
    }
    if (move.meterTo !== undefined) { this.setMeter(move.meterTo, { source: 'riff' }); this.text('Punk drains out of the room.'); }
    if (move.healPct && (move.target === 'self' || source === 'riff')) this.healHp(actor, Math.floor((actor.maxHp * move.healPct) / 100));

    for (const target of targets) {
      if (!target) continue;
      // Non-damaging support effects.
      if (move.scan) {
        this.emit({ type: 'scan', target: target.uid, info: { name: target.name, hp: target.hp, maxHp: target.maxHp, weak: target.weak || [], resist: target.resist || [], text: target.scan || '' } });
        if (target.scan) this.say('phoenix', target.scan, { portrait: 'phoenix_deadpan' });
        // A talkable enemy: Phoenix reads what it is saying in plain words. With Second Opinion they name the handle.
        const st = target.talk ? this.talkState(target) : null;
        if (st && st.read) this.say('phoenix', st.read, { portrait: 'phoenix_deadpan' });
        const fits = st && this.hasNode(actor, 'second_opinion') ? (st.handles || []).find((x) => x.fit) : null;
        if (fits) this.say('phoenix', `My brain thinks it wants ${fits.label}.`, { portrait: 'phoenix_deadpan' });
        if (this.hasNode(actor, 'second_opinion')) this.planFor(target);
        continue;
      }
      if (source === 'sync' && move.healPct) {
        this.healHp(target, Math.floor((target.maxHp * move.healPct) / 100));
        if (move.cureAll) for (const id of clearStatuses(target)) this.emit({ type: 'status', target: target.uid, status: id, on: false });
        this.updateMood(target);
        continue;
      }
      if (move.revive) {
        if (target.ko) {
          this.revive(target, Math.floor((target.maxHp * move.revive) / 100));
          if (move.reviveStatus) this.inflict(target, move.reviveStatus.id, move.reviveStatus.turns);
        }
        continue;
      }
      // REPOSSESS: what it was leaning on belongs to the band now. With nothing to take it is only a hit.
      if (move.takeBuff) {
        const took = strongestBuff(target);
        if (took) {
          removeStatus(target, took);
          this.emit({ type: 'status', target: target.uid, status: took, on: false });
          this.text(`${STATUS[took].name}: repossessed.`);
          for (const m of this.living('party')) this.inflict(m, took, move.takeBuff);
          continue;
        }
      }
      if (move.stripStrongest) {
        const best = strongestBuff(target);
        if (best) { removeStatus(target, best); this.emit({ type: 'status', target: target.uid, status: best, on: false }); this.text(`${STATUS[best].name}: off the market.`); }
      }
      if (move.heal) this.healHp(target, F.heal(move.heal, this.rng.int(0, 20)));
      if (move.allyHealPct) this.healHp(target, Math.floor((target.maxHp * move.allyHealPct) / 100));
      if (move.allyAmp) this.changeAmp(target, move.allyAmp);
      if (move.allyStatus) this.inflict(target, move.allyStatus.id, move.allyStatus.turns);
      for (const id of move.cure || []) this.cure(target, id);
      // Custodial Unit: every bad status comes off one ally (a field status pinned by the story stays).
      if (move.allyCureAll) {
        for (const id of clearStatuses(target, { onlyBad: true })) this.emit({ type: 'status', target: target.uid, status: id, on: false });
        this.updateMood(target);
      }

      // Sub Drop: what it strips comes off whether or not the hit lands.
      for (const id of move.strips || []) if (removeStatus(target, id)) this.emit({ type: 'status', target: target.uid, status: id, on: false });
      // Sorry About Your Divorce: every buff comes off.
      if (move.stripBuffs) for (const id of buffs(target)) { removeStatus(target, id); this.emit({ type: 'status', target: target.uid, status: id, on: false }); }
      // Math Test: more than one status at once.
      for (const st of move.statuses || []) if (this.statusFits(st, target) && this.statusRolls(st, target)) this.inflict(target, st.id, st.turns);
      if (!move.pow && !move.fixed) {
        if (move.status && this.statusFits(move.status, target) && (move.status.chance === undefined || this.statusRolls(move.status, target))) this.inflict(target, move.status.id, move.status.turns);
        // A move that only drains AMP (a canape's Pairing Note).
        if (move.ampLoss && target.side === 'party' && this.isAlive(target) && this.changeAmp(target, -move.ampLoss) < 0 && move.ampLine) this.text(move.ampLine);
        continue;
      }
      // Ground hum: Tube Screamer hits a random ally for half instead.
      let victim = target;
      let extraMult = 1;
      if (move.groundHum && this.rng.chance(move.groundHum)) {
        const allies = this.living('party').filter((c) => c !== actor);
        if (allies.length) { victim = this.rng.pick(allies); extraMult = 0.5; this.text('Ground hum! The amp bites back.'); }
      }
      let dealt = 0;
      for (let h = 0; h < hits; h++) {
        if (!this.isAlive(victim)) break;
        const r = this.attack(actor, victim, move, { source, extraMult, isParty, timing });
        dealt += r.dmg || 0;
        if (r.hit) { res.hits++; if (r.crit) res.crits++; if (r.ko) res.kos++; if (r.dmg > res.best) res.best = r.dmg; }
      }
      if (move.knockOff && this.isAlive(victim) && victim.side === 'enemy' && victim.size <= move.knockOff.size && this.rng.chance(move.knockOff.chance)) {
        this.leave(victim, 'offPanel');
      }
      if (isParty && targets.length === 1 && victim === target) this.bounceWord(actor, victim, dealt, source);
      if (move.removeBuff && this.isAlive(victim)) {
        const b = buffs(victim);
        // AUDIT reads them out and strikes the strongest. Anything else takes the first.
        const audit = move.removeBuff === 'strongest';
        const gone = audit ? strongestBuff(victim) : b[0];
        if (audit) this.text(b.length ? `${victim.name}: ${b.map((id) => STATUS[id].name).join(', ')}.` : `${victim.name}: nothing to strike.`);
        if (gone) { removeStatus(victim, gone); this.emit({ type: 'status', target: victim.uid, status: gone, on: false }); if (audit) this.text(`${STATUS[gone].name}: struck.`); }
      }
    }
    return res;
  }

  /**
   * Punk 2: words are objects. The word off a hit on one enemy lands on the next one over, for a share of the damage.
   * It is not a hit of its own: no roll, no crit, no status, no Punk. It leaves alone what has no HP, what is rated
   * for four-four, and anyone who is being talked down. A fight with no sound has no words.
   */
  bounceWord(actor, from, dealt, source) {
    if (this.hitToon < F.TOON_BOUNCE_LEVEL || !(dealt > 0) || from.side !== 'enemy' || this.quiet || this.ended) return;
    if (!['strum', 'riff', 'sync', 'noise'].includes(source)) return;
    const gap = (e) => Math.abs(e.slot - from.slot);
    const to = this.targetable('enemy')
      .filter((e) => e !== from && !e.noHp && !(e.traits && e.traits.dampened) && !(e.talk && e.talk.state > 0))
      .sort((a, b) => gap(a) - gap(b) || a.slot - b.slot)[0];
    if (!to) return;
    this.emit({ type: 'bounce', from: from.uid, target: to.uid, by: actor.uid });
    this.damage(to, Math.max(1, Math.floor((dealt * F.TOON_BOUNCE_PCT) / 100)), { source: 'bounce', by: actor.uid });
  }

  /** What the board adds to a riff right now, in percent. A germanium fuzz is warm for its first rounds. */
  riffPct(actor) {
    const b = actor.pedals;
    return b ? b.riffPct + (b.warmPct && this.round <= b.warmRounds ? b.warmPct : 0) : 0;
  }

  /** The board on a hit's frequency: an octave makes a riff HIGH as well, an EQ gives STRUM the better of HIGH and LOW. */
  pedalFreq(actor, target, freq, source) {
    const b = actor.side === 'party' ? actor.pedals : null;
    if (!b) return freq;
    if (b.octave && source === 'riff') return [...new Set([].concat(freq, 'HIGH'))];
    if (b.eq && source === 'strum') return F.freqMult('LOW', target) > F.freqMult('HIGH', target) ? 'LOW' : 'HIGH';
    return freq;
  }

  /** The board after a riff that hit something: a chorus plays it a second time, small, and a vibrato bends whoever it hit. */
  pedalTail(actor, move, targets) {
    const b = actor.pedals;
    if (!b || !move.pow || this.ended) return;
    const up = () => targets.filter((t) => t && t.side === 'enemy' && this.isAlive(t) && t.present);
    if (b.wobble && up().length && this.rng.chance(b.wobble)) for (const t of up()) this.inflict(t, 'TEMPO_DOWN', 2);
    if (b.echo && up().length && this.rng.chance(b.echo)) {
      this.text('It lands a second time.');
      for (const t of up()) this.attack(actor, t, { ...move, pow: b.echoPow, status: null, statuses: null, hits: 1, alwaysHit: true }, { source: 'echo' });
    }
  }

  /** One hit roll + damage + on-hit status. Returns { hit, crit, dmg, ko }. */
  attack(actor, target, move, { source = 'strum', extraMult = 1, isParty = actor.side === 'party', timing = null, grid = null } = {}) {
    // Load-Bearing: the first hit on the band each round lands on Diego, at half.
    if (actor.side === 'enemy' && target.side === 'party' && move.pow && !move.dodge && !move.volley && this.loadRound !== this.round) {
      const beam = this.living('party').find((c) => this.hasNode(c, 'load_bearing') && !hasFlag(c, 'untargetable'));
      if (beam) {
        this.loadRound = this.round;
        if (beam !== target) this.text(`${beam.name} is load-bearing.`);
        target = beam;
        extraMult *= TIER3.loadBearing;
      }
    }
    const ea = this.eff(actor);
    const et = this.eff(target);
    const gear = this.equipped(actor);
    // A timed action is not rolled: the press was the roll. It always connects.
    const alwaysHit = !!timing || !!move.alwaysHit || gear.some((g) => g.hit100) || !!actor.hit100;
    const noCrit = !!move.noCrit || gear.some((g) => g.noCrit) || !!actor.noCrit || hasFlag(actor, 'noCrit');
    let hitPct = F.hitChance({ attSpd: ea.spd, tgtSpd: et.spd, accMod: move.acc || 0, outOfTune: hasStatus(actor, 'OUT_OF_TUNE'), alwaysHit });
    // Loud, Not Right: a flat chance, and it cannot miss once the room is at `sureAtToon`.
    if (move.hitPct !== undefined && !alwaysHit) hitPct = move.sureAtToon !== undefined && this.toonLevel >= move.sureAtToon ? 100 : move.hitPct;
    // Duct Tape: the next hit on the holder is absorbed, and that spends it.
    if (hasStatus(target, 'TAPED') && actor.side !== target.side && move.pow) {
      removeStatus(target, 'TAPED');
      this.emit({ type: 'status', target: target.uid, status: 'TAPED', on: false });
      this.emit({ type: 'damage', target: target.uid, amount: 0, miss: true, crit: false, source });
      this.emit({ type: 'sfx', name: 'miss' });
      this.text('The tape takes it.');
      this.actionStats.misses += 1;
      if (move.dodge && this.dodgeQueue && target.side === 'party') this.dodgeQueue.i += 1;
      return { hit: false, crit: false, dmg: 0, ko: false };
    }
    // Rhythm Guitar: Lucky's GUITAR riffs, while Diego stands.
    if (isParty && move.branch === 'guitar' && source === 'riff' && this.living('party').some((c) => c !== actor && this.hasNode(c, 'rhythm_guitar'))) extraMult *= RHYTHM_GUITAR_MULT;
    // A puddle: whatever takes in the whole band goes over it. (Nothing can pick it out.)
    if (hasStatus(target, 'POURED') && actor.side !== target.side) {
      this.emit({ type: 'damage', target: target.uid, amount: 0, miss: true, crit: false, source });
      this.emit({ type: 'sfx', name: 'miss' });
      this.text(`${target.name} is a puddle.`);
      this.actionStats.misses += 1;
      if (move.dodge && this.dodgeQueue && target.side === 'party') this.dodgeQueue.i += 1;
      return { hit: false, crit: false, dmg: 0, ko: false };
    }
    // Flying Squirrel: flat on the floor, the next PHYS hit goes over. That spends it.
    if (hasStatus(target, 'FLAT') && [].concat(move.freq || actor.freq || 'PHYS').includes('PHYS')) {
      removeStatus(target, 'FLAT');
      this.emit({ type: 'status', target: target.uid, status: 'FLAT', on: false });
      this.emit({ type: 'damage', target: target.uid, amount: 0, miss: true, crit: false, source });
      this.emit({ type: 'sfx', name: 'miss' });
      this.text(`It goes over ${target.name}.`);
      this.actionStats.misses += 1;
      return { hit: false, crit: false, dmg: 0, ko: false };
    }
    // Aloft (the Ad Blimp): a PHYS hit from the band does not reach it until something has made it SAG.
    if (target.traits && target.traits.aloft && isParty && !hasStatus(target, 'SAGGING') && [].concat(move.freq || actor.freq || 'PHYS').includes('PHYS')) {
      this.emit({ type: 'damage', target: target.uid, amount: 0, miss: true, crit: false, source });
      this.emit({ type: 'sfx', name: 'miss' });
      this.text(typeof target.traits.aloft === 'string' ? target.traits.aloft : `${target.name} is out of reach.`);
      this.actionStats.misses += 1;
      return { hit: false, crit: false, dmg: 0, ko: false };
    }
    if (actor.lockedIn) extraMult *= LOCK_IN_MULT;
    // BASS riffs on something that is not a bass: a share of their POW.
    if (isParty && move.branch === 'bass') for (const g of gear) if (g.transposed) extraMult *= g.transposed / 100;
    // Fifteen Minutes: whatever Sticky was waiting to play.
    // REST is the same idea, smaller. The two do not add up: the longer wait is the one that counts.
    if (isParty && (actor.waited > 0 || actor.rested)) extraMult *= Math.max(actor.rested || 1, ((this.data.riffs || {}).fifteen_minutes || { hold: [1] }).hold[actor.waited || 0] || 1);
    // The mix (the VFW): somebody has a hand on this member's fader.
    if (isParty && actor.mix) extraMult *= actor.mix;
    if (isParty && source === 'riff' && actor.sidechain > 0) extraMult *= 1 + (SIDECHAIN.pct * actor.sidechain) / 100;
    if (move.vsStuck && hasStatus(target, 'STUCK')) extraMult *= move.vsStuck;
    // The pedalboard: what is plugged in changes the hits its player lands.
    const board = isParty ? actor.pedals : null;
    if (board) {
      if (board.missPct && !alwaysHit) hitPct = Math.max(5, hitPct - board.missPct);
      const pct = source === 'riff' ? this.riffPct(actor) : 0;
      if (pct) extraMult *= 1 + pct / 100;
    }
    // A hit with a dodge is not rolled either: the press decided it. A member who cannot dodge is hit.
    let dodgeAsked = false;
    let forceCrit = !!move.crit;
    if (move.dodge && this.dodgeQueue && target.side === 'party') {
      dodgeAsked = true;
      const v = this.dodgeQueue.list[this.dodgeQueue.i++];
      const pressed = v === true || v > 0;
      // Off the grid: a press on one of his four marks is the wrong answer, and the hit is a crit.
      if (v === -1 && this.canDodge(target)) { forceCrit = true; this.actionStats.wrongPress = (this.actionStats.wrongPress || 0) + 1; this.text('On the grid. That is his grid.'); }
      if (pressed && this.canDodge(target)) {
        this.emit({ type: 'damage', target: target.uid, amount: 0, miss: true, crit: false, source, dodged: true });
        this.emit({ type: 'sfx', name: 'miss' });
        if (move.dodgeText) this.text(String(move.dodgeText).replace('{target}', target.name));
        this.actionStats.misses += 1;
        return { hit: false, crit: false, dmg: 0, ko: false, dodged: true };
      }
    }
    if (!timing && !dodgeAsked && !this.rng.chance(hitPct)) {
      this.emit({ type: 'damage', target: target.uid, amount: 0, miss: true, crit: false, source });
      this.emit({ type: 'sfx', name: 'miss' });
      this.actionStats.misses += 1;
      return { hit: false, crit: false, dmg: 0, ko: false };
    }
    const crit = forceCrit || (timing ? (timing === 'on' && !hasFlag(actor, 'noCrit')) : this.rng.chance(F.critChance({ lck: ea.lck, toon: isParty ? this.hitToon : 0, noCrit }) + (board && !noCrit ? board.crit : 0)));
    const freq = this.pedalFreq(actor, target, move.freq || actor.freq || 'PHYS', source);
    this.actionStats.hits += 1;
    // A bar in place of HP: nothing does damage. The hit is handed to the script, which decides what it means.
    const unmoved = !!(target.traits && target.traits.unmoved);
    if (target.noHp && target.traits && target.traits.noHealth) {
      // No health: the number it would have done is shown, in gray, and goes nowhere. The HUD never fakes one.
      const would = F.damage({ atk: ea.atk, def: et.def, pow: move.pow || 100, variance: this.rng.int(0, 20), freqMult: 1, toon: this.hitToon, isParty, crit, tuning: false, ignoreDef: !!move.ignoreDef, extraMult });
      this.emit({ type: 'damage', target: target.uid, amount: Math.max(0, Math.floor(would)), crit, miss: false, freq, source, by: actor.uid, gray: true });
      this.emit({ type: 'sfx', name: 'hit' });
      if (this.noHealthSaid !== this.log.length) { this.noHealthSaid = this.log.length; if (typeof target.traits.noHealth === 'string') this.text(target.traits.noHealth); }
      this.hook('onBarHit', target, { by: actor, move, source, crit, would });
      return { hit: true, crit, dmg: 0, ko: false };
    }
    if (target.noHp && !unmoved) {
      this.emit({ type: 'damage', target: target.uid, amount: 0, crit, miss: false, freq, source, by: actor.uid, bar: true });
      this.emit({ type: 'sfx', name: 'hit' });
      this.hook('onBarHit', target, { by: actor, move, source, crit });
      return { hit: true, crit, dmg: 0, ko: false };
    }
    // A floor that leans: what is thrown down it lands harder, and what is thrown up it does not. Sound does not care.
    if (this.lean && [].concat(freq).includes('PHYS')) extraMult *= actor.side === this.lean ? LEAN_DOWN : LEAN_UP;
    // DRAGGING: playing heavy. A LOW hit lands a tenth harder.
    if (hasStatus(actor, 'DRAGGING') && [].concat(freq).includes('LOW')) extraMult *= DRAGGING_LOW_MULT;
    // Odd Accent: half again against a shield or a DEF buff, and anything rated for four-four counts as a shield.
    if (move.vsShield && target.side === 'enemy' && ((target.traits && target.traits.dampened) || this.hasDefBuff(target))) extraMult *= move.vsShield;
    // DAMPENED: a hit off Sticky's beat does a tenth, unless a crack lets it in.
    if (isParty && target.traits && target.traits.dampened) extraMult *= this.dampen(actor, target, move, timing);
    // ARMORED: anything that is not a crit does half. Hold Space halves what its holder takes.
    const armored = !!target.armored && !crit;
    if (armored) extraMult *= 0.5;
    extraMult *= damageTakenMult(target);
    // ADAPT (a sticker): the second time one kind of sound lands on the wearer, and every time after, it does a share less.
    const adapt = target.side === 'party' && actor.side === 'enemy' ? this.equipped(target).reduce((n, g) => Math.max(n, g.adapt || 0), 0) : 0;
    if (adapt) {
      const kinds = [].concat(freq);
      target.adapted = target.adapted || [];
      if (kinds.some((k) => target.adapted.includes(k))) {
        extraMult *= 1 - adapt / 100;
        if (!target.adaptSaid) { target.adaptSaid = true; this.text(`${target.name} has heard that one. ADAPT.`); }
      } else for (const k of kinds) target.adapted.push(k);
    }
    // COMMUNE: somebody said something to it, and it is thinking about that instead.
    if (hasStatus(actor, 'COMMUNED')) extraMult *= 0.5;
    // COWARD, SIR: the same half, and it was meant for Phoenix (`doSkill` saw to that).
    if (hasStatus(actor, 'COWARD')) extraMult *= 0.5;
    // Counted in: a quarter more, or half again when the press was on the four.
    if (actor.counted) extraMult *= 1 + actor.counted.pct / 100;
    // A share more or less of everything that lands on them, while a script says so (Lucky, magenta, after the clipping).
    if (target.takes) extraMult *= target.takes;
    // The setlist: the song this round is changes what the band deals and what it takes.
    if (this.song) {
      const fx = this.song.effect;
      if (isParty && target.side === 'enemy' && fx.dealtPct) extraMult *= 1 + fx.dealtPct / 100;
      if (actor.side === 'enemy' && target.side === 'party' && fx.takenPct) extraMult *= 1 + fx.takenPct / 100;
    }
    // DIFFICULTY: an enemy's attack on the band is scaled (EASY 70%, HARD 120%).
    if (actor.side === 'enemy' && target.side === 'party') extraMult *= difficultyOf(this.difficulty).enemyDmg / 100;
    // A sticker that makes the wearer hit harder (DISQUALIFIED: EXCESSIVE TONNAGE).
    // FOUR NOTES: every one Phoenix has played this fight is worth 5% to the whole band.
    const dmgPct = isParty ? gear.reduce((n, g) => n + (g.damagePct || 0), (actor.dmgPct || 0) + this.notes * NOTES.pct) : 0;
    if (dmgPct) extraMult *= 1 + dmgPct / 100;
    // Low End: a LOW riff leaves the floor moving, and the next HIGH or NOISE hit has it under it.
    const heard = [].concat(freq);
    if (isParty && target.rumble && (heard.includes('HIGH') || heard.includes('NOISE'))) { extraMult *= TIER3.lowEnd; target.rumble = false; }
    else if (isParty && source === 'riff' && heard.includes('LOW') && this.hasNode(actor, 'low_end')) target.rumble = true;
    // Filter Sweep: what it resists, it does not resist while the filter is open.
    let fm = F.freqMult(freq, target.side !== 'enemy' ? {} : hasStatus(target, 'FILTERED') ? { ...target, resist: [] } : target);
    if (target.side === 'enemy' && hasStatus(target, 'SLIMED') && [].concat(freq).some((f) => f === 'LOW' || f === 'HIGH')) fm *= 1.25;
    const dmg = F.damage({
      atk: ea.atk, def: et.def, pow: move.pow || 100, variance: board && board.flat ? 10 : this.rng.int(0, 20), freqMult: fm,
      toon: this.hitToon, isParty, crit, tuning: target.tuning, ignoreDef: !!move.ignoreDef, extraMult,
    });
    // A fixed number (Alibi's Quantized Strike: 88, exactly, always). A crit is half again.
    const dealt = move.fixed ? Math.floor(move.fixed * (crit ? 1.5 : 1)) : dmg;
    const ko = this.damage(target, dealt, { crit, freq, source, by: actor.uid, armored, timing, grid });
    // Aloft: a NOISE hit or a crit brings it down where PHYS can reach it, for the rest of this round and the next.
    if (!ko && isParty && target.traits && target.traits.aloft && !hasStatus(target, 'SAGGING') && (crit || [].concat(freq).includes('NOISE'))) {
      this.inflict(target, 'SAGGING', 2, target.traits.sagLine || `${target.name} sags.`);
    }
    if (move.crack) this.addCrack(target);
    if (actor.side === 'enemy' && target.side === 'party' && source === 'skill' && this.hasNode(target, 'angry_cat') && hasStatus(target, 'BRISTLING')) this.answers.push(target.uid);
    // Rip: whatever it had on comes off with it.
    if (move.stripDef) for (const st of [...(target.status || [])]) { const d = STATUS[st.id]; if (d && !d.bad && !d.sticky && d.mods && ((d.mods.defMult || 1) > 1 || (d.mods.defAdd || 0) > 0) && removeStatus(target, st.id)) this.emit({ type: 'status', target: target.uid, status: st.id, on: false }); }
    if (crit) this.emit({ type: 'sfx', name: 'crit' });
    else this.emit({ type: 'sfx', name: 'hit' });
    if (isParty && dmg > this.bestHit) this.bestHit = dmg;
    // On the crash, a hit knocks an enemy's aim off (a lock breaks).
    if (timing === 'on' && target.lock && this.isAlive(target)) this.breakLock(target);
    // On-hit statuses.
    if (move.status && this.isAlive(target) && this.statusFits(move.status, target) && this.statusRolls(move.status, target)) this.inflict(target, move.status.id, move.status.turns);
    // Don't Hug Him: an enemy that hits Sticky with PHYS stays stuck to him.
    if (target.side === 'party' && actor.side === 'enemy' && this.isAlive(actor) && this.hasNode(target, 'dont_hug_him') && [].concat(freq).includes('PHYS')) {
      this.inflict(actor, 'STUCK', 1, `${actor.name} is stuck to ${target.name}.`);
    }
    // Nibble: the hit eats AMP too.
    if (move.ampLoss && target.side === 'party' && this.isAlive(target) && this.changeAmp(target, -move.ampLoss) < 0 && move.ampLine) this.text(move.ampLine);
    // Bruise: a PHYS hit makes it angrier, `max` times at most (the Heirloom Tomato).
    const bruise = target.side === 'enemy' && target.traits && target.traits.bruise;
    if (bruise && this.isAlive(target) && [].concat(freq).includes('PHYS') && (target.bruises || 0) < (bruise.max || 2)) {
      target.bruises = (target.bruises || 0) + 1;
      target.atkPct = (target.atkPct || 0) + (bruise.pct || 10);
      if (bruise.line) this.text(bruise.line);
    }
    if (source === 'strum' && isParty) {
      // THE COLLAR: under the turtleneck, Lucky's crits slime nothing.
      const collared = this.equipped(actor).some((g) => g.noCritSlime === true || g.noCritSlime === actor.id);
      if (crit && actor.traits.critSlimes && !collared && target.side === 'enemy') this.inflict(target, 'SLIMED', 4);
      const inst = (this.data.equipment || {})[actor.equip.instrument];
      if (inst && inst.onHit && target.side === 'enemy' && this.statusRolls({ id: inst.onHit.status, chance: inst.onHit.chance }, target)) this.inflict(target, inst.onHit.status, inst.onHit.turns);
    }
    return { hit: true, crit, dmg, ko };
  }

  // ---- state changes ---------------------------------------------------------------------------

  /** A DEF buff on a combatant: a status that is not bad and raises DEF (DEADPAN, OPAQUE, BAKED). */
  hasDefBuff(c) {
    return (c.status || []).some((st) => { const d = STATUS[st.id]; return d && !d.bad && d.mods && ((d.mods.defMult || 1) > 1 || (d.mods.defAdd || 0) > 0); });
  }

  /**
   * What a band member's hit does to something rated for four-four (`traits.dampened`): Sticky is on his own beat,
   * and so are GUITAR SWING on the crash and Math Rock (`ignoresDampened`). Anyone else does a tenth, unless the
   * target has a crack: the hit spends one and lands in full. Each line is said once an action.
   */
  dampen(actor, target, move, timing) {
    if ((actor.traits && actor.traits.grid13) || move.ignoresDampened || (move.id === 'guitar_swing' && timing === 'on')) return 1;
    if (target.cracks > 0) {
      target.cracks -= 1;
      this.emit({ type: 'crack', who: target.uid, cracks: target.cracks, spent: true });
      if (!this.actionStats.crackSaid) { this.actionStats.crackSaid = true; this.text(DAMPENED_LINES.crack); }
      return 1;
    }
    if (!this.actionStats.humSaid) { this.actionStats.humSaid = true; this.text(DAMPENED_LINES.hum); this.hook('onDampened', target, actor); }
    return DAMPENED_MULT;
  }

  /** `status.only` limits an on-hit status to one member (the Feral Hose's Soak only melts Phoenix). */
  /** Whether a status with a chance lands. A target with `traits.alwaysTakes` never shrugs that one off. */
  statusRolls(status, target) {
    const sure = target.traits && target.traits.alwaysTakes;
    if (sure && sure.includes(statusId(status.id))) return true;
    return this.rng.chance(status.chance ?? 100);
  }

  statusFits(status, target) {
    return !status.only || status.only === target.id || status.only === target.uid;
  }

  /** Apply damage with minHp / invincibility floors, mood swaps, KO and onHpBelow. Returns true on KO. */
  damage(target, amount, { crit = false, freq = null, source = 'skill', by = null, scripted = false, armored = false, timing = null, grid = null } = {}) {
    // Unmoved (Kurt Breezestein): the number is the real one, it is printed like any other and kept in the save var the
    // trait names. It takes nothing off, and his bar is not about it.
    if (target && target.traits && target.traits.unmoved && this.isAlive(target)) {
      const real = Math.max(0, Math.floor(amount));
      this.dealt += real;
      if (typeof target.traits.unmoved === 'string') this.vars[target.traits.unmoved] = this.dealt;
      if (by) this.dmgBy[by] = (this.dmgBy[by] || 0) + real;
      this.emit({ type: 'damage', target: target.uid, amount: real, crit, miss: false, freq, source, by, scripted, armored, timing, grid, unmoved: true });
      this.hook('onUnmoved', target, real);
      return false;
    }
    if (!target || !this.isAlive(target) || target.noHp) return false;
    let dmg = Math.max(0, Math.floor(amount));
    // The deductible: the first of every hit is not covered. One that does not reach it does nothing, and says 0.
    const deductible = target.deductible > 0 ? target.deductible : statusDeductible(target);
    if (deductible > 0 && by) {
      dmg = Math.max(0, dmg - deductible);
      if (dmg === 0) {
        this.emit({ type: 'damage', target: target.uid, amount: 0, zero: true, crit, miss: false, freq, source, by, scripted, armored, timing, grid });
        if (!this.actionStats.deductibleSaid) { this.actionStats.deductibleSaid = true; this.text('Below the deductible.'); }
        this.hook('onDeductible', target);
        return false;
      }
    }
    if (this.nobodyHurt) dmg = 0; // QUIET (Chapter 9): for one round nobody on either side does any damage
    const floor = target.minHp || (target.side === 'party' && this.invincible ? 1 : 0);
    if (floor > 0) dmg = Math.min(dmg, Math.max(0, target.hp - floor));
    // Lands On Its Feet: once a fight, a killing hit leaves its owner at 1 HP.
    let landed = false;
    if (dmg >= target.hp && target.hp > 0 && target.side === 'party' && this.hasNode(target, 'lands_on_its_feet') && !target.landedOnFeet) {
      target.landedOnFeet = true;
      landed = true;
      dmg = target.hp - 1;
    }
    // Punk 3: nobody falls until they look down. Once a fight, the meter pays a level for it.
    let paid = false;
    if (dmg >= target.hp && target.hp > 0 && target.side === 'party' && by && !scripted && this.toonLevel === F.TOON_SAVE_LEVEL && !this.toonSaved) {
      this.toonSaved = true;
      paid = true;
      dmg = target.hp - 1;
    }
    const before = target.hp;
    target.lastBy = by;
    target.hp = Math.max(0, target.hp - dmg);
    if (by) this.dmgBy[by] = (this.dmgBy[by] || 0) + Math.min(dmg, before);
    this.emit({ type: 'damage', target: target.uid, amount: dmg, crit, miss: false, freq, source, by, scripted, armored, timing, grid });
    if (target.side === 'party' && dmg > 0 && !scripted) this.addToon(F.TOON_FILL.damaged, 'damaged');
    // Cordwood: what hits one of them is felt by the other, by half.
    if (this.cord && dmg > 1 && source !== 'cord' && this.cord.uids.includes(target.uid)) {
      const other = this.find(this.cord.uids.find((u) => u !== target.uid));
      if (other && this.isAlive(other)) this.damage(other, Math.floor(dmg * TIER3.cord), { source: 'cord', by });
    }
    if (paid) {
      this.emit({ type: 'toonSave', who: target.uid });
      this.text(`${target.name} does not look down.`);
      this.setMeter(this.meter - F.TOON_SAVE_COST, { source: 'save' });
    }
    if (target.side === 'party') this.updateMood(target);
    if (landed) this.text(`${target.name} lands on its feet.`);
    // onHpBelow thresholds (fire once per threshold).
    for (const t of this.script.hpBelow || []) {
      if ((t.who === target.uid || t.who === target.id) && before * 100 > t.pct * target.maxHp && target.hp * 100 <= t.pct * target.maxHp) {
        const key = `${target.uid}:${t.pct}`;
        if (!this.hpBelowFired.has(key)) { this.hpBelowFired.add(key); this.hook('onHpBelow', target.uid, t.pct); }
      }
    }
    if (target.hp <= 0) return this.handleZero(target);
    return false;
  }

  handleZero(target, { stacked = null } = {}) {
    if (target.side === 'enemy') {
      this.hook('onDefeat', target.uid);
      if (!target.present || target.fled || target.offPanel || target.hp > 0) { target.stacked = false; return false; }
      this.clearLock(target); // knocked down: whoever it was aiming at is no longer TARGETED
      target.ko = true;
      // It was holding it: what it took comes back when it falls (the Late Fee's Fine).
      if (target.held > 0 && target.traits && target.traits.holds) {
        this.moneySpent = Math.max(0, this.moneySpent - target.held);
        this.moneyTaken = Math.max(0, (this.moneyTaken || 0) - target.held);
        target.held = 0;
        this.text(target.traits.holds);
      }
      if (stacked) {
        // BAJONKA stacked it: it has fallen, for the hooks and the rewards. It is not knocked out on screen. It is at
        // the back of the audience in a bow, and nobody saw, so nothing goes on the Punk meter.
        this.emit({ type: 'stack', who: target.uid });
        this.text(stacked);
        this.checkEnd();
        return true;
      }
      this.emit({ type: 'ko', who: target.uid });
      this.emit({ type: 'sfx', name: 'ko' });
      this.text(`${target.name} is done.`);
      this.addToon(F.TOON_FILL.enemyKo, 'ko');
      this.checkEnd();
      return true;
    }
    const encore = hasStatus(target, 'ENCORE');
    target.ko = true;
    target.tuning = false;
    clearStatuses(target);
    // Whoever was aiming at this member has nothing to shoot: the locks drop, and the next turn picks again.
    for (const e of this.enemies()) if (e.lock && e.lock.target === target.uid) this.clearLock(e);
    if (removeStatus(target, 'TARGETED')) this.emit({ type: 'status', target: target.uid, status: 'TARGETED', on: false });
    this.emit({ type: 'ko', who: target.uid });
    this.emit({ type: 'sfx', name: 'ko' });
    this.text(`${target.name} is down!`);
    this.updateMood(target);
    // The Lighter: the room holds them up and chants. They stand back up at a quarter, once, and nothing counts the drop.
    if (encore) {
      this.text(`Lighters up. ENCORE! ${target.name} gets back up.`);
      this.revive(target, Math.floor((target.maxHp * ENCORE_PCT) / 100));
      return true;
    }
    this.hook('onDefeat', target.uid);
    this.checkEnd();
    return true;
  }

  /** Stand a KO'd member back up at `hp` (the Hotdish; the Chorus's finale). No-op on the living. */
  revive(target, hp = 1) {
    if (!target || !target.ko || !target.present) return false;
    target.ko = false;
    target.hp = Math.max(1, Math.min(target.maxHp, Math.floor(hp)));
    this.emit({ type: 'status', target: target.uid, status: 'KO', on: false });
    this.emit({ type: 'heal', target: target.uid, amount: target.hp, revive: true });
    this.updateMood(target);
    return true;
  }

  healHp(target, amount) {
    if (!target || target.ko) return 0;
    const dh = Math.max(0, Math.min(amount, target.maxHp - target.hp));
    target.hp += dh;
    this.emit({ type: 'heal', target: target.uid, amount: dh });
    if (target.side === 'party') this.updateMood(target);
    return dh;
  }

  changeAmp(target, delta) {
    if (!target || target.maxAmp === undefined) return 0;
    const before = target.amp;
    target.amp = Math.max(0, Math.min(target.maxAmp, target.amp + delta));
    if (target.amp !== before) this.emit({ type: 'amp', who: target.uid, value: target.amp, delta: target.amp - before });
    return target.amp - before;
  }

  /** Inflict a status (immunities / cancels respected). Returns true when applied. */
  inflict(target, id, turns, line = null) {
    const sid = statusId(id);
    if (!sid || !target || (!this.isAlive(target) && sid !== 'KO')) return false;
    // Hold the Beat (Warner): the band cannot be TEMPO DOWNed while the drummer who has it stands.
    if (sid === 'TEMPO_DOWN' && target.side === 'party') {
      const keeper = this.living('party').find((c) => c.traits && c.traits.holdTheBeat);
      if (keeper) {
        if (this.beatHeldAt !== this.log.length) { this.beatHeldAt = this.log.length; this.text(`${keeper.name} holds the beat.`); }
        return false;
      }
    }
    // Real Estate: nothing new goes up while it is off the market.
    if (!STATUS[sid].bad && hasStatus(target, 'OFF_MARKET')) { this.text(`${target.name}: ${STATUS[sid].name}. No vacancy.`); return false; }
    const ok = applyStatus(target, sid, turns);
    if (ok) {
      this.emit({ type: 'status', target: target.uid, status: sid, on: true });
      if (line) this.text(line);
      if (sid === 'BRISTLING' || sid === 'RESOLVED') this.updateMood(target);
      if (STATUS[sid].skipsTurn && !STATUS[sid].keepsLock && target.lock) this.breakLock(target);
      if (STATUS[sid].halvesToon || sid === 'BRUISED') this.updateMood(target);
    }
    return ok;
  }

  /** Lucky's palette as HUD: 'rage' while BRISTLING or locked magenta on the map, 'deflated' below 25%, 'bruised' at KO. */
  updateMood(c) {
    if (!c || !c.moodSheets) return;
    let mood = 'calm';
    if (c.ko || hasStatus(c, 'BRUISED')) mood = 'bruised';
    else if (hasStatus(c, 'BRISTLING') || hasStatus(c, 'RESOLVED') || this.flags.luckyRageLocked || c.moodLock === 'rage') mood = 'rage';
    else if (c.hp * 4 < c.maxHp || c.moodLock === 'deflated') mood = 'deflated';
    else if (c.moodLock === 'resolve') mood = 'resolve';
    if (c.mood !== mood) {
      c.mood = mood;
      this.emit({ type: 'mood', who: c.uid, mood, sheet: mood === 'calm' ? c.sprite : (c.moodSheets[mood] || c.sprite) });
    }
  }

  /** Add Punk points (party-only fills). Brian halves; player cap 99. */
  addToon(points, source = '') {
    if (points <= 0 || this.meter >= this.meterCap) return 0;
    const gain = F.toonGain(points, { halved: this.hasBrian() || this.party().some((c) => c.halvesToon || hasFlag(c, 'halvesToon') || this.equipped(c).some((g) => g.halvesToon)) });
    if (gain <= 0) return 0;
    this.setMeter(this.meter + gain, { source });
    return gain;
  }

  /** Set the meter; `force` lets scripts reach 100. Fires onToon for every new level reached. */
  setMeter(value, { force = false, source = '' } = {}) {
    // Players never rise past 99; a scripted 100 is kept (never pulled back down by the cap).
    const cap = force ? F.METER_MAX : Math.max(this.meterCap, Math.min(this.meter, F.METER_MAX));
    const before = this.meter;
    this.meter = Math.max(this.meterFloor || 0, Math.min(cap, Math.floor(value)));
    if (this.meter === before) return;
    this.emit({ type: 'meter', value: this.meter, level: this.toonLevel, delta: this.meter - before, source });
    const lvl = this.toonLevel;
    if (lvl > this.toonFired) {
      for (let l = this.toonFired + 1; l <= lvl; l++) {
        this.emit({ type: 'toon', level: l });
        this.toonFired = l;
        // The first time the band gets to Punk 2 and Punk 3, what the level does.
        if (TOON_TIPS[l] && !this.flags[`toonTip${l}`]) { this.flags[`toonTip${l}`] = true; this.toast(TOON_TIPS[l], { tip: true }); }
        this.hook('onToon', l);
      }
    } else if (lvl < this.toonFired) {
      this.toonFired = lvl;
    }
  }

  /**
   * An enemy leaves the fight (flee / knocked off-panel). No XP, no money. The `onLeave(m, who, how)`
   * hook runs before the end check so a script can hold the win (THE SET: the last cop gone arms The
   * Eternity instead of ending the battle).
   */
  leave(c, how = 'flee') {
    if (!c || !c.present || c.ko || c.fled || c.offPanel) return;
    if (how === 'offPanel') c.offPanel = true; else c.fled = true;
    this.emit({ type: 'leave', who: c.uid, how });
    this.emit({ type: 'sfx', name: how === 'offPanel' ? 'kraaang' : 'flee' });
    // `leave`: a move took it off the stage, and the move said so.
    if (how !== 'leave') this.text(how === 'offPanel' ? `${c.name} is knocked off-panel!` : `${c.name} flees!`);
    this.hook('onLeave', c.uid, how);
    this.checkEnd();
  }

  /** A party member joins mid-battle (tutorial Phoenix). */
  join(seed) {
    const c = this.makePartyCombatant(seed, this.party().length);
    c.acted = true; // joins after the current action; plays next round
    c.joined = true; // setup.applyResults adds them to the real party
    this.combatants.push(c);
    this.emit({ type: 'join', who: c.uid, name: c.name, sprite: c.sprite, slot: c.slot });
    this.text(`${c.name} jumps in!`);
    return c;
  }

  /** An enemy spawns mid-battle (backup cops). */
  spawn(entry) {
    const c = this.makeEnemyCombatant(entry, this.enemies().length);
    c.acted = true;
    this.combatants.push(c);
    this.emit({ type: 'spawn', who: c.uid, name: c.name, sprite: c.sprite, size: c.size, slot: c.slot });
    return c;
  }

  /** Swap a combatant's form / sheet (Ryan's possession, Brian fried, cop mohawk). */
  transform(uid, { form = null, sheet = null, size = null } = {}) {
    const c = this.find(uid);
    if (!c) return;
    if (form) {
      c.form = form;
      const f = c.forms && c.forms[form];
      if (f) { sheet = sheet || f.sheet; size = size || f.size || c.size; }
    }
    if (sheet) c.sprite = sheet;
    if (size) c.size = size;
    this.emit({ type: 'transform', who: uid, sheet: c.sprite, form: c.form, size: c.size });
  }

  lockInput(on = true) {
    this.inputLocked = !!on;
    this.emit({ type: 'lockInput', on: this.inputLocked });
  }

  /** Presentation pause (scripts: the three Eternity words 900 ms apart). */
  wait(ms) { return this.emit({ type: 'wait', ms }); }

  /**
   * A scripted choice put to the player (THE SET: [Keep fighting it] / [Let go]). Emits
   * `{ type: 'prompt', options, resolve, answered }`; the scene turns it into a real `ui.choice` and calls
   * `resolve(index)`, which runs `onAnswer(index, model)` on the spot (the model is synchronous, so whatever the
   * answer emits queues right behind the prompt). Until it is answered, `advance()` returns `{ prompt }` instead
   * of an actor and `checkEnd()` holds, so nothing moves past the question. Answering twice is a no-op.
   */
  prompt(options, onAnswer, { auto = null } = {}) {
    // `auto`: the option the scene picks under auto-advance when no test has asked for another (the list: [That's enough]).
    const ev = { type: 'prompt', options: [...options], resolve: null, answered: null, auto };
    ev.resolve = (index) => {
      if (ev.answered !== null) return ev.answered;
      const i = Math.max(0, Math.min(ev.options.length - 1, index | 0));
      ev.answered = i;
      if (this.pendingPrompt === ev) this.pendingPrompt = null;
      this.log.push({ round: this.round, prompt: ev.options, index: i });
      if (typeof onAnswer === 'function') onAnswer(i, this);
      return i;
    };
    this.pendingPrompt = ev;
    return this.emit(ev);
  }

  /**
   * Scripted NOISE word fired on someone's behalf regardless of meter, turn or KO (the forced
   * KRAAANG, DOOM). Damage uses `who`'s stats; `pow` overrides the word's power (DOOM = 999 flat).
   */
  forceNoise(word, who, { pow = null, flat = null } = {}) {
    const actor = this.find(who) || this.party()[0];
    const n = this.moveFor(actor, word) || { id: word, kind: 'noise', name: String(word).toUpperCase(), word, target: 'allEnemies', level: 4 };
    this.emit({ type: 'anim', who: actor.uid, key: 'riff' });
    this.emit({ type: 'word', word: n.word || word, who: actor.uid, level: n.level || 4, scripted: true });
    this.text(`${n.name}!`);
    const targets = this.living('enemy');
    if (flat !== null) {
      for (const t of targets) this.damage(t, flat, { source: 'noise', by: actor.uid, scripted: true, freq: 'NOISE' });
    } else if (n.pow || pow) {
      this.applyMove(actor, { ...n, pow: pow || n.pow, scripted: true }, targets, 'noise');
    }
    if (n.uiTear) this.emit({ type: 'uiTear', level: n.uiTear });
    this.hook('onAction', actor, { cmd: 'noise', word, scripted: true });
    return n;
  }

  // ---- end of battle --------------------------------------------------------------------------

  checkEnd() {
    if (this.ended) return this.result;
    if (this.suspendEnd || this.pendingPrompt) return null; // a script is mid-sequence (The Eternity) or waiting on a choice; it finishes itself
    // Kurt, in Chapter 8: the one enemy whose bar is not for emptying.
    if (this.enemies().some((c) => c.ko && c.traits && c.traits.losesAtZero)) return this.finish('lose');
    if (this.living('enemy').length === 0) return this.finish('win');
    // HIDING and CONFUSED members are not standing: a band whose only upright members are behind the amp has lost.
    const controllable = this.party().filter((c) => c.controllable && !c.auto);
    const standing = (c) => !c.ko && !hasStatus(c, 'HIDING') && !hasStatus(c, 'CONFUSED');
    if (controllable.length && !controllable.some(standing)) {
      if (this.noLose) {
        if (!this.wipeFired) { this.wipeFired = true; this.hook('onWipe'); }
        return this.result;
      }
      return this.finish('lose');
    }
    return null;
  }

  /** End the battle with a result; computes rewards on a win. Scripts call `model.finish('win')`. */
  finish(result) {
    if (this.ended) return this.result;
    this.result = result;
    this.current = null;
    if (result === 'win') {
      this.rewards = this.computeRewards();
      this.emit({ type: 'win' });
      this.emit({ type: 'reward', ...this.rewards });
      for (const up of this.rewards.levelups) this.emit({ type: 'levelup', ...up });
    } else {
      this.emit({ type: result });
    }
    return result;
  }

  computeRewards() {
    const enc = this.encounter || {};
    const killed = this.enemies().filter((c) => c.ko);
    // An enemy that was talked into leaving pays its XP in full, and its money only if it is a person (`walked.pay`).
    const walked = this.enemies().filter((c) => c.walked && !c.ko);
    const xp = enc.fixedXp ?? [...killed, ...walked].reduce((s, c) => s + (c.xp || 0), 0);
    let money = (enc.fixedMoney ?? (killed.reduce((s, c) => s + (c.money || 0), 0) + walked.reduce((s, c) => s + Math.floor((c.money || 0) * (c.walked.pay || 0)), 0))) + (this.bonusMoney || 0);
    // Stickers (POTATO BELT): +N% money from fights, once, the largest one on stage.
    const pct = Math.max(0, ...this.party().flatMap((c) => this.equipped(c).map((g) => g.moneyPct || 0)));
    if (pct > 0 && money > 0) money += Math.max(1, Math.floor((money * pct) / 100));
    const drops = [];
    for (const c of killed) for (const d of c.drops || []) if (this.rng.chance((d.chance ?? 1) * 100)) drops.push(d.item);
    for (const d of enc.drops || []) if (this.rng.chance((d.chance ?? 1) * 100)) drops.push(d.item);
    // What a script hands over on its own terms (the Thought Leader, talked down, pays a third Green Drink).
    drops.push(...(this.bonusDrops || []));
    const levelups = [];
    const table = this.data.xpTable || [0];
    const riffs = this.data.riffs || {};
    for (const c of this.party()) {
      if (c.fixedLevel) continue;
      const total = (c.xp || 0) + xp;
      let lvl = 1;
      for (let i = 1; i < table.length; i++) if (total >= table[i]) lvl = i + 1;
      if (lvl > (c.level || 1)) {
        const learned = (c.riffs || []).filter((id) => riffs[id] && (riffs[id].level || 1) > c.level && (riffs[id].level || 1) <= lvl).map((id) => riffs[id].name);
        const syncs = (c.syncs || []).filter((id) => riffs[id] && !riffs[id].aiOnly && (riffs[id].level || 1) > c.level && (riffs[id].level || 1) <= lvl).map((id) => riffs[id].name);
        levelups.push({ who: c.uid, from: c.level, to: lvl, riffs: learned.concat(syncs) });
      }
    }
    return { xp, money, scrap: enc.scrap || 0, drops, levelups };
  }
}
