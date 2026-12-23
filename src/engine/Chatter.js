// Talk that does not stop the player (docs/chapters/CH05_DESIGN.md "Under the text box"): people in the room going on
// with a conversation in boxes that open and close by themselves (UIScene.live).
//
//   "chatter": [{
//     "condition": "flags.ch05_puddle",      the first set whose condition holds is the one being said
//     "gap": 900,                            ms with no box between two lines
//     "loop": true,                          start again after the last line (default true)
//     "lines": [{ "who": "diego", "text": "…" }]
//   }]
//
// A line waits while the player is not in control. A window that opens closes the box, and the set goes on with its
// next line afterwards. `current` picks the set and is pure.

/** The set being said now, or null. */
export function current(sets, evaluate, state) {
  return (sets || []).find((s) => s.lines && s.lines.length && (!s.condition || evaluate(s.condition, state))) || null;
}

export class Chatter {
  /** @param {object[]} sets @param {{pick: (sets: object[]) => object|null, say: (line: object) => Promise<void>, isOpen: () => boolean, hush: () => void}} on */
  constructor(sets, on) {
    this.sets = sets;
    this.on = on;
    this.set = null;
    this.i = 0;
    this.wait = 0;
    /** The box this set has up, or null. */
    this.talking = null;
  }

  update(delta, active) {
    const set = this.on.pick(this.sets);
    // Only its own box is cut off: a script may have one up too.
    if (set !== this.set) { if (this.talking) this.on.hush(); this.set = set; this.i = 0; this.wait = 0; }
    if (!set || !active || this.on.isOpen()) return;
    if (this.i >= set.lines.length) { if (set.loop === false) return; this.i = 0; }
    this.wait -= Math.min(100, delta);
    if (this.wait > 0) return;
    const box = this.talking = {};
    Promise.resolve(this.on.say(set.lines[this.i++])).then(() => { if (this.talking === box) this.talking = null; });
    this.wait = set.gap ?? 900;
  }

  debug() { return { set: this.set ? this.sets.indexOf(this.set) : -1, i: this.i }; }
}
