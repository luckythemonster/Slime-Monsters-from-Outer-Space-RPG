// Talk that does not stop the player (docs/chapters/CH05_DESIGN.md "Under the text box"): people in the room going on
// with a conversation in boxes that open and close by themselves (UIScene.live).
//
//   "chatter": [{
//     "condition": "flags.ch05_puddle",      the first set whose condition holds is the one being said
//     "gap": 900,                            ms with no box between two lines
//     "loop": true,                          start again after the last line (default true)
//     "tail": [{ "who", "text" }],           said round and round after the last line, in place of starting again. `{n}`
//                                            in one is a number that goes up each time round, from `from` (default 1)
//     "once": "flags.vanTalk_bench",         said through once, ever: the flag is set when its last box closes, and the
//                                            set is skipped from then on. Van talk is made of these (STORY_BIBLE.md).
//     "lines": [{ "who": "diego", "text": "…" }]
//   }]
//
// A line waits while the player is not in control. A window that opens closes the box, and the set goes on with its
// next line afterwards. `current` picks the set and is pure.

/** The set being said now, or null. */
export function current(sets, evaluate, state) {
  return (sets || []).find((s) => s.lines && s.lines.length && !(s.once && evaluate(s.once, state)) && (!s.condition || evaluate(s.condition, state))) || null;
}

export class Chatter {
  /** @param {object[]} sets @param {{pick: (sets: object[]) => object|null, say: (line: object) => Promise<void>, isOpen: () => boolean, hush: () => void, done?: (set: object) => void}} on */
  constructor(sets, on) {
    this.sets = sets;
    this.on = on;
    this.set = null;
    this.i = 0;
    /** Times round the set's `tail`. */
    this.rounds = 0;
    this.wait = 0;
    /** The box this set has up, or null. */
    this.talking = null;
  }

  update(delta, active) {
    const set = this.on.pick(this.sets);
    // Only its own box is cut off: a script may have one up too.
    if (set !== this.set) {
      if (this.talking) this.on.hush();
      // A breath between one talk and the next.
      this.wait = this.set && this.set.once && set ? (set.rest ?? 5000) : 0;
      this.set = set; this.i = 0; this.rounds = 0;
    }
    if (!set || !active || this.on.isOpen()) return;
    const tail = set.tail && set.tail.length ? set.tail : null;
    if (tail && this.i >= set.lines.length + tail.length) { this.i = set.lines.length; this.rounds += 1; }
    if (!tail && this.i >= set.lines.length) {
      if (set.once) { if (!this.talking && this.on.done) this.on.done(set); return; }
      if (set.loop === false) return;
      this.i = 0;
    }
    this.wait -= Math.min(100, delta);
    if (this.wait > 0) return;
    const box = this.talking = {};
    const at = this.i++;
    const line = at < set.lines.length ? set.lines[at] : this.counted(tail[at - set.lines.length], set);
    Promise.resolve(this.on.say(line)).then(() => { if (this.talking === box) this.talking = null; });
    this.wait = set.gap ?? 900;
  }

  /** A tail line with this round's number in it. */
  counted(line, set) { return { ...line, text: line.text.replace('{n}', String((set.from ?? 1) + this.rounds)) }; }

  debug() { return { set: this.set ? this.sets.indexOf(this.set) : -1, i: this.i }; }
}
