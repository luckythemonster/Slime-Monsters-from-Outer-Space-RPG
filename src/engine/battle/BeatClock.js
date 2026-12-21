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
/** Sticky's bar: thirteen eighths, grouped 3 3 3 2 2. The first of each group is an accent (1-based). */
export const GRID_ACCENT_STEPS = [1, 4, 7, 10, 12];

export class BeatClock {
  /**
   * @param {object} o
   * @param {number} [o.bpm] tempo used when no song clock is available (the encounter's song, or 120)
   * @param {number} [o.beatsPerBar]
   * @param {() => number} o.now frame clock in ms
   * @param {() => ({time: number, barDur: number, beatsPerBar: number}|null)} [o.song] the playing song's clock
   */
  constructor({ bpm = 120, beatsPerBar = 4, accents = null, now, song = null, strict = false } = {}) {
    this.bpm = bpm > 0 ? bpm : 120;
    this.beatsPerBar = beatsPerBar > 0 ? beatsPerBar : 4;
    /** The strong beats of an odd bar, 1-based (Sticky's thirteen: [1, 4, 7, 10, 12]); null in four. */
    this.accents = Array.isArray(accents) && accents.length ? [...accents] : null;
    this.now = now;
    this.song = song;
    /**
     * Only follow a song in this clock's own metre. Sticky cannot play in four: with him on stage a song in four is
     * left to play, and the lamp keeps its own thirteen on the frame clock.
     */
    this.strict = !!strict;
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
    const raw = typeof this.song === 'function' ? this.song() : null;
    const s = raw && this.strict && (raw.beatsPerBar || this.beatsPerBar) !== this.beatsPerBar ? null : raw;
    if (s && s.barDur > 0 && Number.isFinite(s.time) && s.time >= 0) {
      if (this.lastSong === null || s.time !== this.lastSong) { this.lastSong = s.time; this.lastSongAt = t; }
      if (t - this.lastSongAt <= 250) {
        if (!this.usingSong) this.usingSong = true;
        const barMs = s.barDur * 1000;
        const ms = s.time * 1000;
        const inBar = ((ms % barMs) + barMs) % barMs;
        const beats = s.beatsPerBar || this.beatsPerBar;
        const accents = s.accents || (beats === this.beatsPerBar ? this.accents : null);
        return { barMs, inBar, beat: Math.min(beats - 1, Math.floor((inBar / barMs) * beats)), beatsPerBar: beats, accents, phase: inBar / barMs, bar: Math.floor(ms / barMs), source: 'song' };
      }
    } else {
      this.lastSong = null;
    }
    // Frame clock. Re-anchor when the song clock drops out so the bar does not jump under the player.
    if (this.usingSong) { this.usingSong = false; this.origin = t; }
    const barMs = (60000 / this.bpm) * this.beatsPerBar;
    const ms = Math.max(0, t - this.origin);
    const inBar = ms % barMs;
    return { barMs, inBar, beat: Math.min(this.beatsPerBar - 1, Math.floor((inBar / barMs) * this.beatsPerBar)), beatsPerBar: this.beatsPerBar, accents: this.accents, phase: inBar / barMs, bar: Math.floor(ms / barMs), source: 'frame' };
  }

  /**
   * Where the five accents of a grid bar fall, in ms from its downbeat (docs/chapters/CH03_DESIGN.md "The 13-step
   * grid"). A grid bar is always thirteen steps: in a song in thirteen it is the song's own bar; in anything else
   * the bar is cut into thirteen. Returns `{ barMs, stepMs, at: [ms, ms, ms, ms, ms] }`.
   */
  gridAccents(info = this.read()) {
    const steps = 13;
    const accents = info.beatsPerBar === steps && info.accents && info.accents.length === GRID_ACCENT_STEPS.length ? info.accents : GRID_ACCENT_STEPS;
    const stepMs = info.barMs / steps;
    return { barMs: info.barMs, stepMs, at: accents.map((a) => (a - 1) * stepMs) };
  }

  /** Judge a press `ms` after a grid bar's downbeat against accent `i` of that bar. */
  judgeAccent(ms, atMs, mode = 'normal') {
    const windowMs = TIMING_WINDOWS[mode] ?? TIMING_WINDOWS.normal;
    const offsetMs = Math.abs(ms - atMs);
    return { result: offsetMs <= windowMs ? 'on' : 'off', offsetMs, windowMs };
  }

  /**
   * Swing (docs/chapters/CH04_DESIGN.md "Swing"): the second eighth of a beat sits two thirds of the way through
   * it. Where a press made now falls in its beat: `{ beatMs, pos (ms into the beat), lateMs (distance to the nearest
   * swung eighth), cleanMs (distance to the nearest beat) }`.
   */
  swing(info = this.read()) {
    const beatMs = info.barMs / info.beatsPerBar;
    const pos = ((info.inBar % beatMs) + beatMs) % beatMs;
    const d = Math.abs(pos - (beatMs * 2) / 3);
    return { beatMs, pos, lateMs: Math.min(d, beatMs - d), cleanMs: Math.min(pos, beatMs - pos) };
  }

  /**
   * Judge a press made now against the back third of the nearest beat. `on` is late enough; `clean` is a press on
   * the beat itself, which is the wrong answer in a swung fight and is told so; anything else is `off`. Where the
   * two windows overlap (WIDE at a fast tempo) the nearer target decides.
   * @returns {{result: 'on'|'clean'|'off', offsetMs: number, windowMs: number}}
   */
  judgeSwing(mode = 'normal') {
    const windowMs = TIMING_WINDOWS[mode] ?? TIMING_WINDOWS.normal;
    const { lateMs, cleanMs } = this.swing();
    if (lateMs <= windowMs && lateMs <= cleanMs) return { result: 'on', offsetMs: lateMs, windowMs };
    if (cleanMs <= windowMs) return { result: 'clean', offsetMs: lateMs, windowMs };
    return { result: lateMs <= windowMs ? 'on' : 'off', offsetMs: lateMs, windowMs };
  }

  /**
   * Where four quarter notes fall in the same grid bar (Alibi's beat, CH04_DESIGN.md "Off the grid"), in ms from
   * its downbeat. The first is on the downbeat, with Sticky's first accent.
   */
  quarterMarks(info = this.read()) {
    return [0, 1, 2, 3].map((i) => (info.barMs * i) / 4);
  }

  /** How far a press made now is from the nearest accent (from `from` on) and the nearest of the four marks. */
  gridDistances(info = this.read(), from = 0) {
    const ms = info.inBar;
    const dist = (a) => { const d = Math.abs(ms - a); return Math.min(d, info.barMs - d); };
    const acc = this.gridAccents(info).at.slice(from);
    const accMs = Math.min(...acc.map(dist));
    const markMs = Math.min(...this.quarterMarks(info).map(dist));
    return { accMs, markMs };
  }

  /**
   * The offgrid dodge: a press on one of Sticky's accents that is not his first and not on one of the four marks.
   * `on` dodges; `mark` is a press on his grid (the hit lands and is a crit); `off` is neither. Where windows
   * overlap the nearer target decides.
   * @returns {{result: 'on'|'mark'|'off', offsetMs: number, windowMs: number}}
   */
  judgeOffGrid(mode = 'normal', info = this.read()) {
    const windowMs = TIMING_WINDOWS[mode] ?? TIMING_WINDOWS.normal;
    const { accMs, markMs } = this.gridDistances(info, 1);
    if (accMs <= windowMs && accMs < markMs) return { result: 'on', offsetMs: accMs, windowMs };
    if (markMs <= windowMs) return { result: 'mark', offsetMs: markMs, windowMs };
    return { result: 'off', offsetMs: Math.min(accMs, markMs), windowMs };
  }

  /**
   * The cycle judge (CH04_DESIGN.md "The cycle judge"): `on` is one of Sticky's five accents, the first included;
   * `clean` is a quarter note in four that is not an accent; `off` is neither.
   * @returns {{result: 'on'|'clean'|'off', offsetMs: number, windowMs: number}}
   */
  judgeCycle(mode = 'normal', info = this.read()) {
    const windowMs = TIMING_WINDOWS[mode] ?? TIMING_WINDOWS.normal;
    if (windowMs === Infinity) return { result: 'on', offsetMs: 0, windowMs };
    const { accMs, markMs } = this.gridDistances(info, 0);
    if (accMs <= windowMs && accMs <= markMs) return { result: 'on', offsetMs: accMs, windowMs };
    if (markMs <= windowMs) return { result: 'clean', offsetMs: markMs, windowMs };
    return { result: 'off', offsetMs: Math.min(accMs, markMs), windowMs };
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
