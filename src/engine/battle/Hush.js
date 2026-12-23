// The silent bar (docs/chapters/CH05_DESIGN.md "THE OSMIUM DOZEN" and E5-10): a rhythm fight nobody can hear. Pure
// module: no Phaser, no clock. A round is one bar of thirteen. On each accent (3 3 3 2 2) one machine is about to
// sound, and the prompt says which hand stops it. The scene judges the time of a press; this judges the hand.
//
//   machines   four on stage, a wave at a time. A wave's machines take 1, then 2, then 3 hits each
//   prompts    the bar, all of it, before it starts: `[{ accent, uid, dir, done }]`, five at most. A machine is never
//              asked for more hits than it has left, so the last bar of a wave can be shorter
//   press      the right hand on the accent is a hit. Anything else, or nothing, lets one sound out: one letter.
//              EASY charges a letter for every second one
//   clean bar  every prompt stopped: three letters go out
//   listen     three letters go out, and a machine he already finished wants one more hit
//   still      after the twelfth: the letters go out by themselves, and a press lights one

/** The three hands. `state` is what the machine shows, `verb` what Sticky does to it. */
export const HANDS = {
  left: { state: 'closed', verb: 'stomp', label: 'STOMP' },
  up: { state: 'open', verb: 'smother', label: 'SMOTHER' },
  right: { state: 'trailing', verb: 'rip', label: 'RIP' },
};
export const DIRS = Object.keys(HANDS);
export const HUSH = { waves: [1, 2, 3], size: 4, accents: 5, clean: 3, listen: 3 };

export class HushBar {
  /** @param {{int: Function, pick: Function}} rng @param {{waves?: number[], easy?: boolean}} [o] */
  constructor(rng, { waves = HUSH.waves, easy = false } = {}) {
    this.rng = rng;
    this.waves = [...waves];
    this.easy = !!easy;
    this.wave = -1;
    this.machines = [];
    this.prompts = [];
    /** 'bar' while there is something to stop, 'still' after the last one, 'done' when the room is dark. */
    this.phase = 'bar';
    this.bars = 0;
    this.misses = 0;
    this.downs = 0;
  }

  get left() { return this.machines.reduce((n, m) => n + m.left, 0); }

  /** Put the next wave on the floor, on these uids. False when there is no next wave. */
  nextWave(uids) {
    if (this.wave + 1 >= this.waves.length) return false;
    this.wave += 1;
    this.machines = uids.map((uid) => ({ uid, need: this.waves[this.wave], left: this.waves[this.wave] }));
    this.deal();
    return true;
  }

  /** Deal the next bar: a machine for each accent while there is one with a hit to spare, never twice running if it can help it. */
  deal() {
    const planned = new Map();
    this.prompts = [];
    let last = null;
    for (let accent = 0; accent < HUSH.accents; accent++) {
      const open = this.machines.filter((m) => m.left - (planned.get(m.uid) || 0) > 0);
      if (!open.length) break;
      const least = Math.min(...open.map((m) => planned.get(m.uid) || 0));
      let pool = open.filter((m) => (planned.get(m.uid) || 0) === least);
      if (pool.length === 1 && pool[0].uid === last && open.length > 1) pool = open;
      const other = pool.filter((m) => m.uid !== last);
      const m = this.rng.pick(other.length ? other : pool);
      planned.set(m.uid, (planned.get(m.uid) || 0) + 1);
      last = m.uid;
      this.prompts.push({ accent, uid: m.uid, dir: this.rng.pick(DIRS), done: null });
    }
    return this.prompts;
  }

  /**
   * Answer prompt `i` with a hand, or null for nothing in time. Returns null when it was answered already, else
   * `{ hit, uid, dir, down (that machine is finished), letter (it lights one) }`.
   */
  press(i, dir) {
    const p = this.prompts[i];
    if (!p || p.done !== null) return null;
    const m = this.machines.find((x) => x.uid === p.uid);
    p.done = dir === p.dir;
    if (p.done) {
      m.left = Math.max(0, m.left - 1);
      if (m.left === 0) this.downs += 1;
      return { hit: true, uid: p.uid, dir: p.dir, down: m.left === 0, letter: 0 };
    }
    this.misses += 1;
    return { hit: false, uid: p.uid, dir: p.dir, down: false, letter: this.easy && this.misses % 2 === 1 ? 0 : 1 };
  }

  /** The bar is over: what it was worth. `{ clean, waveDone, last }`. */
  endBar() {
    this.bars += 1;
    const clean = this.prompts.length > 0 && this.prompts.every((p) => p.done === true);
    const waveDone = this.left === 0;
    const last = waveDone && this.wave + 1 >= this.waves.length;
    if (last) this.phase = 'still';
    else if (!waveDone) this.deal();
    return { clean, waveDone, last };
  }

  /** LISTEN: one more hit for a machine he had finished, or for one he had not. Returns its uid. */
  listen() {
    const down = this.machines.filter((m) => m.left === 0);
    const m = this.rng.pick(down.length ? down : this.machines);
    if (m.left === 0) this.downs -= 1;
    m.left += 1;
    this.deal();
    return m.uid;
  }
}

export default HushBar;
