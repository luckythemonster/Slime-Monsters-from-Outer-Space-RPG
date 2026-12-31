// How a direction key moves whoever the player is, on every map and in solo. Pure (no Phaser).
//
//   standing, a tap at a new side   turns, and stays on the tile
//   standing, the key held          turns, then walks once it has been down TURN_MS
//   standing, the way they face     walks at once
//   walking, any direction          walks at once: a corner never hitches
//   a tap that lands mid-step       turns when the step ends, unless a direction is still held: then it is a corner
import { DIRS } from '../config.js';

/** How long a new direction is held before the turn becomes a step. A tap is shorter than this. */
export const TURN_MS = 110;

export class Steering {
  constructor() { this.reset(); }

  /** Forget everything: a script, a window or a move of its own has the player. */
  reset() {
    this.walking = false;
    /** The turn being held: { dir, at } or null. */
    this.turn = null;
    /** The last direction pressed during a step: { dir, stride } or null. */
    this.queued = null;
  }

  /** Once a frame while a step is under way: remember what is pressed. */
  during(input) {
    this.walking = true;
    this.turn = null;
    for (const d of DIRS) if (input.justPressed(d)) this.queued = { dir: d, stride: input.stride === d };
  }

  /**
   * Once a frame while standing on a tile. `input.stride` names a direction that skips the turn (Debug.press).
   * @returns {{dir: string, walk: boolean}|null} walk: take the step. Otherwise only face that way.
   */
  next(input, time, facing) {
    const q = this.queued;
    this.queued = null;
    const held = input.heldDirection();
    if (q) return q.stride || held || q.dir === facing ? this.go(q.dir) : this.face(q.dir, time);
    // A tap can go down and up between two frames: it was pressed, and it is not held.
    const dir = held || DIRS.find((d) => input.justPressed(d));
    if (!dir) { this.walking = false; this.turn = null; return null; }
    if (this.walking || input.stride === dir) return this.go(dir);
    if (this.turn && this.turn.dir === dir) return time - this.turn.at >= TURN_MS ? this.go(dir) : null;
    return dir === facing ? this.go(dir) : this.face(dir, time);
  }

  go(dir) { this.walking = true; this.turn = null; return { dir, walk: true }; }

  face(dir, time) { this.walking = false; this.turn = { dir, at: time }; return { dir, walk: false }; }
}
