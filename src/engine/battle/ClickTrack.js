// The click track (docs/STORY_BIBLE.md "The whole game": "Click track, and a second tell"). Pure: no Phaser.
// With CLICK TRACK on in Options, every timed input has a click at the moment it wants the press: the crash, the
// back third of a swung beat, an accent of Sticky's, a hit arriving, a machine's turn in the silent bar.
// Each timed prompt tells the track, once a frame, how far away its nearest target is. The track answers true
// on the frame to click.

/** A target this close, in ms, is clicked now and not on the next frame. Half a frame at sixty a second. */
export const CLICK_SLACK_MS = 9;
/** A target has to get this far away again before the next one can click. */
export const CLICK_REARM_MS = 30;

export class ClickTrack {
  constructor() { this.reset(); }

  /** A new prompt: nothing is remembered from the last one. */
  reset() {
    this.armed = true;
    this.falling = false;
    this.prev = Infinity;
  }

  /**
   * @param {number} ms how far the nearest target is from now, before or after it
   * @returns {boolean} true when the click sounds on this frame
   */
  feed(ms) {
    const d = Math.abs(Number(ms));
    if (!Number.isFinite(d)) { this.prev = Infinity; return false; }
    let click = false;
    if (this.armed) {
      if (d < this.prev) this.falling = true;
      // On the target, or just past it on a long frame: the distance had been falling and has turned.
      if (d <= CLICK_SLACK_MS || (this.falling && d > this.prev && this.prev <= CLICK_REARM_MS * 2)) { click = true; this.armed = false; }
    } else if (d > CLICK_REARM_MS) {
      this.armed = true;
      this.falling = false;
    }
    this.prev = d;
    return click;
  }
}

export default ClickTrack;
