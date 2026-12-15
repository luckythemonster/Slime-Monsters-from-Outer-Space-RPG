// The deadline tag (docs/chapters/CH02_DESIGN.md "UI and presentation"; docs/chapters/CH03_DESIGN.md "The deadline
// tag goes live"). Pure module: no Phaser. Everything it knows is in the save, under `vars`:
//
//   vars.deadlineLabel   the label on the tag (EVICTION, RENT DUE). No label, no tag.
//   vars.deadlineValue   what the tag reads while nothing is counting (PENDING, FINALIZED, 30 DAYS)
//   vars.deadlineLeft    seconds left, while the clock is live. A number here is what makes it live.
//   vars.deadlineOut     true once a live clock has reached 0:00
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

/** Seconds as the tag prints them: 20:00, 19:59, 1:05, 0:00. */
export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(Number(seconds) || 0));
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
    return { text: `${label}: ${formatClock(left)}`, live: true, urgent: left < URGENT_SECONDS, out: left <= 0 };
  }
  const value = vars.deadlineValue;
  return { text: value !== undefined && value !== '' ? `${label}: ${value}` : String(label), live: false, urgent: false, out: false };
}

/** Start the clock: the label, and the seconds on it. */
export function start(state, { label = null, seconds = 0 } = {}) {
  if (label) state.vars.deadlineLabel = String(label);
  state.vars.deadlineLeft = Math.max(0, Number(seconds) || 0);
  delete state.vars.deadlineOut;
  if (state.vars.deadlineLeft <= 0) state.vars.deadlineOut = true;
}

/** Stop counting and leave a label behind (EVICTION: FINALIZED). */
export function stop(state, { label = null, value = undefined } = {}) {
  delete state.vars.deadlineLeft;
  if (label) state.vars.deadlineLabel = String(label);
  if (value !== undefined) state.vars.deadlineValue = value;
}

/**
 * One frame of play time. Returns what happened: `{ second }` when the printed second changed under two minutes
 * (the tick), `{ out }` on the frame the clock reaches 0:00 (the phone buzzes once), or null.
 * @param {object} state GameState @param {number} deltaMs
 */
export function tick(state, deltaMs) {
  if (!isLive(state)) return null;
  const vars = state.vars;
  const before = vars.deadlineLeft;
  if (before <= 0) return null;
  const left = Math.max(0, before - Math.min(MAX_FRAME_MS, Math.max(0, deltaMs)) / 1000);
  vars.deadlineLeft = left;
  if (left <= 0) { vars.deadlineOut = true; return { out: true, second: true }; }
  const changed = Math.ceil(left) !== Math.ceil(before);
  return changed && left < URGENT_SECONDS ? { second: true } : null;
}
