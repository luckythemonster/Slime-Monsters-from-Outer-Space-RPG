// The deadline tag (docs/chapters/CH02_DESIGN.md "UI and presentation"; docs/chapters/CH03_DESIGN.md "The deadline
// tag goes live"). Pure module: no Phaser. Everything it knows is in the save, under `vars`:
//
//   vars.deadlineLabel   the label on the tag (EVICTION, RENT DUE). No label, no tag.
//   vars.deadlineValue   what the tag reads while nothing is counting (PENDING, FINALIZED, 30 DAYS)
//   vars.deadlineLeft    seconds left, while the clock is live. A number here is what makes it live.
//   vars.deadlineOut     true once a live clock has reached 0:00
//   vars.deadlineLong    it reads 00:00:45, and it does not tick out loud (Chapter 5's last minute)
//   vars.deadlineHold    'box': the clock stops while a window is open. true: it stops until a script lets it go
//   vars.deadlineFloor   the clock stops here by itself, and vars.deadlineOnFloor (a script id) runs
//
// `{"deadline": {"label": "EVICTION", "seconds": 1200}}` starts it and `{"deadline": {"runOut": true}}` spins it
// down (engine/EventRunner.js). The scenes that are play time call `tick` every frame: the field (cutscenes
// included) and the battle. The pause menu, Options, the save prompt and a hidden tab are not play time, and the
// clock holds there because nobody calls `tick`.

/** Under this many seconds the tag is red and ticks. */
export const URGENT_SECONDS = 120;
/** No frame is longer than this to the clock: a stalled tab does not eat the deadline. */
const MAX_FRAME_MS = 250;

/** True while the clock is counting (or has stopped at 0:00). */
export function isLive(state) {
  return !!state && !!state.vars && typeof state.vars.deadlineLeft === 'number' && !!state.vars.deadlineLabel;
}

/** Every key a clock keeps under `vars`. */
export const KEYS = ['deadlineLabel', 'deadlineValue', 'deadlineLeft', 'deadlineOut', 'deadlineLong', 'deadlineHold', 'deadlineFloor', 'deadlineOnFloor'];

/** Seconds as the tag prints them: 20:00, 19:59, 1:05, 0:00. `long`: 00:00:45. */
export function formatClock(seconds, long = false) {
  const s = Math.max(0, Math.ceil(Number(seconds) || 0));
  if (long) return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':');
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * What the tag reads right now, or null when there is none: `{ text, live, urgent, out }`. `urgent` is the red
 * state (under two minutes), `out` is 0:00 (the tag blinks there).
 */
export function tag(state) {
  const vars = (state && state.vars) || {};
  const label = vars.deadlineLabel;
  if (!label) return null;
  if (isLive(state)) {
    const left = Math.max(0, vars.deadlineLeft);
    return { text: `${label}: ${formatClock(left, !!vars.deadlineLong)}`, live: true, urgent: left < URGENT_SECONDS, out: left <= 0 };
  }
  const value = vars.deadlineValue;
  return { text: value !== undefined && value !== '' ? `${label}: ${value}` : String(label), live: false, urgent: false, out: false };
}

/**
 * Start the clock: the label, and the seconds on it. `long`, `hold`, `floor` and `onFloor` stay as they were when they
 * are not given; null (or false) takes one off.
 */
export function start(state, { label = null, seconds = 0, long, hold, floor, onFloor } = {}) {
  for (const [k, v] of Object.entries({ deadlineLong: long, deadlineHold: hold, deadlineFloor: floor, deadlineOnFloor: onFloor })) {
    if (v === undefined) continue;
    if (v === null || v === false) delete state.vars[k]; else state.vars[k] = v;
  }
  if (label) state.vars.deadlineLabel = String(label);
  state.vars.deadlineLeft = Math.max(0, Number(seconds) || 0);
  delete state.vars.deadlineOut;
  if (state.vars.deadlineLeft <= 0) state.vars.deadlineOut = true;
}

/** `{"deadline": {"hold": true}}`: what the clock says stays on it, and the floor comes off. */
export function hold(state, how = true) {
  if (!isLive(state)) return;
  if (how) state.vars.deadlineHold = how; else delete state.vars.deadlineHold;
  delete state.vars.deadlineFloor;
  delete state.vars.deadlineOnFloor;
}

/** Stop counting and leave a label behind (EVICTION: FINALIZED). */
export function stop(state, { label = null, value = undefined } = {}) {
  for (const k of ['deadlineLeft', 'deadlineLong', 'deadlineHold', 'deadlineFloor', 'deadlineOnFloor']) delete state.vars[k];
  if (label) state.vars.deadlineLabel = String(label);
  if (value !== undefined) state.vars.deadlineValue = value;
}

/**
 * One frame of play time. Returns what happened: `{ second }` when the printed second changed under two minutes
 * (the tick), `{ out }` on the frame the clock reaches 0:00 (the phone buzzes once), or null.
 * With a floor, `{ floor: script id | true }` on the frame it is reached. A long clock never asks for the tick.
 * @param {object} state GameState @param {number} deltaMs @param {{busy?: boolean}} [o] `busy`: a window is open
 */
export function tick(state, deltaMs, { busy = false } = {}) {
  if (!isLive(state)) return null;
  const vars = state.vars;
  if (vars.deadlineHold === true || (vars.deadlineHold === 'box' && busy)) return null;
  const before = vars.deadlineLeft;
  if (before <= 0) return null;
  const floor = Math.max(0, Number(vars.deadlineFloor) || 0);
  if (floor > 0 && before <= floor) return null;
  const left = Math.max(floor, before - Math.min(MAX_FRAME_MS, Math.max(0, deltaMs)) / 1000);
  vars.deadlineLeft = left;
  if (floor > 0 && left <= floor) return { floor: vars.deadlineOnFloor || true };
  if (left <= 0) { vars.deadlineOut = true; return { out: true, second: true }; }
  const changed = Math.ceil(left) !== Math.ceil(before);
  return changed && !vars.deadlineLong && left < URGENT_SECONDS ? { second: true } : null;
}
