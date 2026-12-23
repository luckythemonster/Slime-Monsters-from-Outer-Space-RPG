// The card hand (docs/chapters/CH05_DESIGN.md "The Audit"): a command window of cards instead of commands. Pure
// module: no Phaser, no model. It knows the deck, the hand and what a set of cards is worth; the encounter's script
// decides what that does to anybody.
//
// A card is a part of a sentence: an opener, a subject or a closer. One of each is a sentence. One or two cards are
// a fragment. Two of the same part cannot be said together. Subjects carry the topic they answer. A word that has been played once has
// been heard, and is worth half from then on.

export const PARTS = Object.freeze(['opener', 'subject', 'closer']);
export const TOPICS = Object.freeze({ noise: 'THE NOISE', lease: 'THE LEASE', metrics: 'THE METRICS' });

const card = (id, part, text, weight, topic = null) => Object.freeze({ id, part, text, weight, topic });

/** Phoenix's vocabulary: six openers, six subjects (two to a topic), six closers. */
export const DECK = Object.freeze([
  card('synergizing', 'opener', 'WE ARE SYNERGIZING', 7),
  card('beta_testing', 'opener', 'WE ARE BETA-TESTING', 7),
  card('leveraging', 'opener', 'WE ARE LEVERAGING', 6),
  card('aligning', 'opener', 'WE ARE ALIGNING', 6),
  card('pivoting', 'opener', 'WE ARE PIVOTING', 5),
  card('onboarding', 'opener', 'WE ARE ONBOARDING', 5),
  card('audio_wellness', 'subject', 'OUR AUDIO-WELLNESS INITIATIVE', 7, 'noise'),
  card('silence', 'subject', 'OUR SILENCE DELIVERABLES', 5, 'noise'),
  card('bandwidth', 'subject', 'OUR TENANT-RETENTION BANDWIDTH', 7, 'lease'),
  card('paradigm', 'subject', 'OUR LOCALIZED PARADIGM', 5, 'lease'),
  card('synergy_metrics', 'subject', 'OUR SYNERGY METRICS', 7, 'metrics'),
  card('competencies', 'subject', 'OUR CORE COMPETENCIES', 5, 'metrics'),
  card('per_my_last', 'closer', 'PER MY LAST EMAIL', 7),
  card('proactively', 'closer', 'PROACTIVELY', 7),
  card('holistically', 'closer', 'HOLISTICALLY', 6),
  card('end_of_day', 'closer', 'BY END OF DAY', 6),
  card('going_forward', 'closer', 'GOING FORWARD', 5),
  card('at_scale', 'closer', 'AT SCALE', 5),
]);

/** The rules' own numbers. */
export const HAND = Object.freeze({ size: 5, swaps: 2, match: 1.5, heard: 0.5, fragment: 0.5 });

export class CardHand {
  /** @param {import('./rng.js').Rng} rng @param {{deck?: object[], size?: number, swaps?: number}} [opts] */
  constructor(rng, { deck = DECK, size = HAND.size, swaps = HAND.swaps } = {}) {
    this.rng = rng;
    this.size = size;
    this.swaps = swaps;
    this.byId = new Map(deck.map((c) => [c.id, c]));
    this.draw = this.shuffle([...deck]);
    this.discard = [];
    /** @type {object[]} */
    this.hand = [];
    /** Ids that have been played: he has heard them. */
    this.heard = new Set();
    this.circled = false;
    this.fill();
  }

  shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) { const j = this.rng.int(0, i); [list[i], list[j]] = [list[j], list[i]]; }
    return list;
  }

  /** One card off the deck: one of `part` when it is asked for and the deck has one. Null when there are none left. */
  take(part = null) {
    if (!this.draw.length) { this.draw = this.shuffle(this.discard); this.discard = []; }
    if (part) {
      let i = this.draw.findIndex((c) => c.part === part);
      if (i < 0) {
        // The rest of the deck is what was put down. The card asked for may be in there.
        const j = this.discard.findIndex((c) => c.part === part);
        if (j >= 0) return this.discard.splice(j, 1)[0];
        i = this.draw.length - 1;
      }
      return i >= 0 ? this.draw.splice(i, 1)[0] : null;
    }
    return this.draw.pop() || null;
  }

  missing() { return PARTS.filter((p) => !this.hand.some((c) => c.part === p)); }

  /** Draw back up to a full hand. `helpful` draws the parts the hand has none of first (CIRCLE BACK). */
  fill({ helpful = false } = {}) {
    while (this.hand.length < this.size) {
      const c = this.take(helpful ? this.missing()[0] || null : null);
      if (!c) break;
      this.hand.push(c);
    }
    this.sort();
  }

  /** Openers, then subjects, then closers, so a sentence reads down the hand. */
  sort() { this.hand.sort((a, b) => PARTS.indexOf(a.part) - PARTS.indexOf(b.part) || b.weight - a.weight || (a.id < b.id ? -1 : 1)); }

  has(id) { return this.hand.some((c) => c.id === id); }
  weightOf(c) { return c.weight * (this.heard.has(c.id) ? HAND.heard : 1); }

  /** A round begins: CIRCLE BACK is good again. */
  newRound() { this.circled = false; }

  /**
   * What these cards would be worth, without playing them.
   * @param {string[]} ids @param {string|null} topic what was asked
   * @returns {{cards: object[], sentence: boolean, match: boolean, heard: string[], value: number}}
   */
  read(ids, topic = null) {
    const cards = [...new Set(ids)].map((id) => this.hand.find((c) => c.id === id)).filter(Boolean);
    cards.sort((a, b) => PARTS.indexOf(a.part) - PARTS.indexOf(b.part));
    const sentence = cards.length === 3 && PARTS.every((p) => cards.some((c) => c.part === p));
    const heard = cards.filter((c) => this.heard.has(c.id)).map((c) => c.id);
    const subject = cards.find((c) => c.part === 'subject');
    // A subject he has heard answers nothing.
    const match = sentence && !!topic && subject.topic === topic && !heard.includes(subject.id);
    const sum = cards.reduce((n, c) => n + this.weightOf(c), 0);
    return { cards, sentence, match, heard, value: Math.round(sum * (sentence ? 1 : HAND.fragment) * (match ? HAND.match : 1)) };
  }

  /** Why these cards cannot be said, or null. */
  sayReason(ids) {
    if (!ids.length) return 'Pick your words.';
    if (ids.length > 3) return 'Three at most.';
    const cards = ids.map((id) => this.hand.find((c) => c.id === id));
    if (cards.some((c) => !c)) return 'Not in the hand.';
    if (new Set(cards.map((c) => c.part)).size < cards.length) return 'One of each kind.';
    return null;
  }

  /** Say them: they are heard, they leave the hand, and the hand fills up again. Null when they cannot be said. */
  play(ids, topic = null) {
    if (this.sayReason(ids)) return null;
    const said = this.read(ids, topic);
    for (const c of said.cards) { this.heard.add(c.id); this.hand.splice(this.hand.indexOf(c), 1); this.discard.push(c); }
    this.fill();
    return said;
  }

  /** Why CIRCLE BACK is closed for these cards, or null. */
  circleReason(ids) {
    if (this.circled) return 'Once a round.';
    if (!ids.length) return `Pick up to ${this.swaps} to swap.`;
    if (ids.length > this.swaps) return `${this.swaps === 2 ? 'Two' : this.swaps} at most.`;
    if (ids.some((id) => !this.has(id))) return 'Not in the hand.';
    return null;
  }

  /** CIRCLE BACK: put these down and draw as many, a missing part first. Free, once a round. */
  circleBack(ids) {
    if (this.circleReason(ids)) return false;
    const out = ids.map((id) => this.hand.find((c) => c.id === id));
    this.hand = this.hand.filter((c) => !out.includes(c));
    this.fill({ helpful: true });
    this.discard.push(...out);
    this.circled = true;
    return true;
  }
}

/**
 * What a player would do with this hand: `{ circle: ids }` first when swapping helps, else `{ play: ids }`. Auto-advance
 * and the tests play by it. `fit` answers the question, `any` makes any sentence, `fragment` never finishes one.
 * @param {CardHand} h @param {string|null} topic @param {'fit'|'any'|'fragment'} [policy]
 */
export function suggest(h, topic, policy = 'fit') {
  const best = (part) => h.hand.filter((c) => c.part === part).sort((a, b) => h.weightOf(b) - h.weightOf(a));
  if (policy === 'fragment') return { play: h.hand.length ? [h.hand[0].id] : [] };
  const fits = (c) => c.topic === topic && !h.heard.has(c.id);
  const [o, s, c] = PARTS.map(best);
  if (policy === 'fit') s.sort((a, b) => Number(fits(b)) - Number(fits(a)));
  const whole = o.length && s.length && c.length;
  const right = whole && (policy !== 'fit' || fits(s[0]));
  if (!right && !h.circled) {
    // Keep the best of each part (and nothing off the topic, when the topic is the point); swap two of the rest.
    const keep = new Set([o[0], policy === 'fit' && s[0] && !fits(s[0]) && !whole ? null : s[0], c[0]].filter(Boolean).map((x) => x.id));
    if (policy === 'fit' && whole && !fits(s[0])) keep.delete(s[0].id);
    const out = h.hand.filter((x) => !keep.has(x.id)).sort((a, b) => Number(b.part === 'subject') - Number(a.part === 'subject') || h.weightOf(a) - h.weightOf(b));
    if (out.length) return { circle: out.slice(0, h.swaps).map((x) => x.id) };
  }
  if (whole) return { play: [o[0].id, s[0].id, c[0].id] };
  return { play: [o[0], s[0], c[0]].filter(Boolean).map((x) => x.id) };
}

export default CardHand;
