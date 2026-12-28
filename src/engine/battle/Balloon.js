// A balloon (docs/chapters/CH09_DESIGN.md "A balloon"): somebody talks, and what they say covers part of the HUD. The box
// grows while the sentence comes out, then he stops for breath, and that is the window to slap it. Pure module: no Phaser.
//
//   const b = new Balloon({ mode, grow });     b.press(ms) -> 'slap' | 'early' | 'out' | 'late'
//                                              b.read(ms)  -> { phase: 'grow' | 'breath' | 'done', share }
//
// `ms` counts from the first letter. A press before the breath sends the arm through, and it is gone for half a second.
// A press while it is gone starts that half second again, so one early press can still be saved and mashing cannot.

export const BALLOON = { grow: 1400, breath: { normal: 600, wide: 1200 }, arm: 500, said: 0.72 };

export class Balloon {
  /** @param {{mode?: 'normal'|'wide'|'auto', grow?: number}} [o] `mode` is the TIMING setting */
  constructor({ mode = 'normal', grow = BALLOON.grow } = {}) {
    this.mode = mode;
    this.grow = grow;
    this.breath = BALLOON.breath[mode] || BALLOON.breath.normal;
    this.armBack = -Infinity;
    this.early = 0;
    this.result = null;
  }

  get end() { return this.grow + this.breath; }

  read(ms) {
    if (ms < this.grow) return { phase: 'grow', share: Math.max(0, ms) / this.grow };
    return { phase: ms < this.end ? 'breath' : 'done', share: 1 };
  }

  press(ms) {
    if (this.result) return 'late';
    const { phase } = this.read(ms);
    if (phase === 'done') return 'late';
    if (ms < this.armBack) { this.armBack = ms + BALLOON.arm; return 'out'; }
    if (phase === 'grow') { this.armBack = ms + BALLOON.arm; this.early += 1; return 'early'; }
    this.result = 'on';
    return 'slap';
  }
}

/** How much of the sentence is out: most of it while it grows, and the rest only after nobody has stopped him. */
export function spoken(text, share, landed = false) {
  const t = String(text ?? '');
  if (landed) return t;
  const stop = Math.max(1, t.lastIndexOf(' ', Math.floor(t.length * BALLOON.said)));
  return t.slice(0, Math.ceil(stop * Math.min(1, Math.max(0, share))));
}

/** What is left showing over a row once it has landed: the end of the sentence, as many whole words as fit. */
export function tail(text, cols) {
  const words = String(text ?? '').split(' ');
  let out = words.pop() || '';
  while (words.length && `${words[words.length - 1]} ${out}`.length <= cols) out = `${words.pop()} ${out}`;
  return out.slice(-cols);
}
