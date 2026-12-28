// The slow beat (docs/chapters/CH08_DESIGN.md "PUT IT BACK"): one chord every four seconds. Hold as Kurt's arm comes up,
// let go when it lands. Pure module: no Phaser, no audio. The map and the duel both read the bar from a BeatClock at
// `SLOW_BPM` and hand it here.
//
//   const hold = new SlowHold({ mode, clock });
//   hold.press();                          the button went down: the chord it is for is chosen now
//   hold.tick() -> null | 'late'           once a frame, while it is held
//   hold.release() -> 'early' | 'on' | 'late'

/** Four beats of a second each: the bar is the chord. */
export const SLOW_BPM = 60;
export const SLOW_MS = 4000;
/** Half-widths of the window, by the TIMING setting. Twice Chapter 2's, because the beat is that much slower. */
export const SLOW_WINDOWS = { normal: 180, wide: 320, auto: Infinity };
/** A press this close to the chord is too late to be for it: it is for the next one. */
export const MIN_HOLD_MS = 300;
/** The arm: it starts up this long before the chord, and is all the way up this long before it. */
const ARM_UP_MS = 1800;
const ARM_TOP_MS = 350;
/** Held this long past the window, the chord has gone by. */
const LET_GO_MS = 350;

/** How high Kurt's arm is, 0 (on the strings) to 1 (all the way up), `inBar` ms after the last chord. */
export function armAt(inBar, barMs = SLOW_MS) {
  const left = barMs - inBar;
  if (left >= ARM_UP_MS) return 0;
  if (left > ARM_TOP_MS) return (ARM_UP_MS - left) / (ARM_UP_MS - ARM_TOP_MS);
  return Math.max(0, left / ARM_TOP_MS);
}

/** The arm in three poses, for a drawing with three frames: 0 down, 1 on its way, 2 up. */
export const armPose = (inBar, barMs = SLOW_MS) => { const a = armAt(inBar, barMs); return a <= 0.05 ? 0 : a < 0.7 ? 1 : 2; };

/** How far the nearest chord is, in ms: negative before it lands. */
export const chordOffset = (inBar, barMs = SLOW_MS) => (inBar > barMs / 2 ? inBar - barMs : inBar);

export class SlowHold {
  /** @param {{mode?: 'normal'|'wide'|'auto', clock: {read: () => {inBar: number, barMs: number, bar: number}}}} o */
  constructor({ mode = 'normal', clock }) {
    this.mode = SLOW_WINDOWS[mode] ? mode : 'normal';
    this.clock = clock;
    this.windowMs = SLOW_WINDOWS[this.mode];
    /** The bar whose downbeat this hold is for, or null while nothing is held. */
    this.target = null;
    this.offsetMs = null;
  }

  get held() { return this.target !== null; }

  press() {
    const t = this.clock.read();
    this.target = t.bar + (t.barMs - t.inBar < MIN_HOLD_MS ? 2 : 1);
    this.offsetMs = null;
  }

  /** Ms from the chord this hold is for: negative before it. */
  offset() {
    const t = this.clock.read();
    return (t.bar - this.target) * t.barMs + t.inBar;
  }

  /** AUTO lets go by itself on the chord. Anybody else who holds through it is late. */
  tick() {
    if (!this.held) return null;
    const off = this.offset();
    if (this.mode === 'auto') { if (off < 0) return null; return this.done(0, 'on'); }
    return off > this.windowMs + LET_GO_MS ? this.done(off, 'late') : null;
  }

  release() {
    if (!this.held) return null;
    // On AUTO the press was the whole job: letting go early does not take it back.
    if (this.mode === 'auto') return null;
    const off = this.offset();
    return this.done(off, off < -this.windowMs ? 'early' : off > this.windowMs ? 'late' : 'on');
  }

  done(off, result) { this.offsetMs = off; this.target = null; return result; }
}
