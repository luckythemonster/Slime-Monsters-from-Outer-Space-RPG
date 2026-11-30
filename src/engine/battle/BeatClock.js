// The beat clock (docs/chapters/CH02_DESIGN.md "The beat"): where the bar is, and whether a press landed on its
// downbeat (the crash). Pure module: no Phaser, no WebAudio. The caller hands it two time sources:
//
//   song()  -> { time, barDur, beatsPerBar } | null   the playing song's own clock, in seconds since it started
//                                                     (AudioEngine.beatInfo()); null when nothing is playing
//   now()   -> ms                                     a frame clock, used when the song clock is missing or stalled
//
// The lamp and the judge read only this clock, never the audio directly. If no song is playing, or the audio clock
// is not advancing (muted tab, headless browser, context not unlocked yet), the clock runs from the frame clock at
// the encounter's BPM, so the fight is the same fight with the sound off.

/** Half-widths of the timing window in ms, by the TIMING setting. AUTO never asks for a press. */
export const TIMING_WINDOWS = { normal: 90, wide: 180, auto: Infinity };
export const TIMING_MODES = ['normal', 'wide', 'auto'];
/** No press within this many bars counts as off the crash. */
export const TIMED_BARS = 2;

export class BeatClock {
  /**
   * @param {object} o
   * @param {number} [o.bpm] tempo used when no song clock is available (the encounter's song, or 120)
   * @param {number} [o.beatsPerBar]
   * @param {() => number} o.now frame clock in ms
   * @param {() => ({time: number, barDur: number, beatsPerBar: number}|null)} [o.song] the playing song's clock
   */
  constructor({ bpm = 120, beatsPerBar = 4, now, song = null } = {}) {
    this.bpm = bpm > 0 ? bpm : 120;
    this.beatsPerBar = beatsPerBar > 0 ? beatsPerBar : 4;
    this.now = now;
    this.song = song;
    this.origin = now();
    /** Last song time seen and when: a song clock that has not moved for 250 ms is treated as stalled. */
    this.lastSong = null;
    this.lastSongAt = 0;
    this.usingSong = false;
  }

  /** Length of a bar in ms on the clock in use. */
  get barMs() {
    const info = this.read();
    return info.barMs;
  }

  /**
   * The clock right now: `{ barMs, inBar (ms since the last crash), beat (0-based), beatsPerBar, phase (0..1), bar,
   * source: 'song' | 'frame' }`.
   */
  read() {
    const t = this.now();
    const s = typeof this.song === 'function' ? this.song() : null;
    if (s && s.barDur > 0 && Number.isFinite(s.time) && s.time >= 0) {
      if (this.lastSong === null || s.time !== this.lastSong) { this.lastSong = s.time; this.lastSongAt = t; }
      if (t - this.lastSongAt <= 250) {
        if (!this.usingSong) this.usingSong = true;
        const barMs = s.barDur * 1000;
        const ms = s.time * 1000;
        const inBar = ((ms % barMs) + barMs) % barMs;
        const beats = s.beatsPerBar || this.beatsPerBar;
        return { barMs, inBar, beat: Math.min(beats - 1, Math.floor((inBar / barMs) * beats)), beatsPerBar: beats, phase: inBar / barMs, bar: Math.floor(ms / barMs), source: 'song' };
      }
    } else {
      this.lastSong = null;
    }
    // Frame clock. Re-anchor when the song clock drops out so the bar does not jump under the player.
    if (this.usingSong) { this.usingSong = false; this.origin = t; }
    const barMs = (60000 / this.bpm) * this.beatsPerBar;
    const ms = Math.max(0, t - this.origin);
    const inBar = ms % barMs;
    return { barMs, inBar, beat: Math.min(this.beatsPerBar - 1, Math.floor((inBar / barMs) * this.beatsPerBar)), beatsPerBar: this.beatsPerBar, phase: inBar / barMs, bar: Math.floor(ms / barMs), source: 'frame' };
  }

  /** Distance in ms from now to the nearest crash (the downbeat of this bar or the next). */
  offset() {
    const { barMs, inBar } = this.read();
    return Math.min(inBar, barMs - inBar);
  }

  /**
   * Judge a press made now against the nearest crash.
   * @param {'normal'|'wide'|'auto'} [mode]
   * @returns {{result: 'on'|'off', offsetMs: number, windowMs: number}}
   */
  judge(mode = 'normal') {
    const windowMs = TIMING_WINDOWS[mode] ?? TIMING_WINDOWS.normal;
    const offsetMs = this.offset();
    return { result: offsetMs <= windowMs ? 'on' : 'off', offsetMs, windowMs };
  }
}

export default BeatClock;
