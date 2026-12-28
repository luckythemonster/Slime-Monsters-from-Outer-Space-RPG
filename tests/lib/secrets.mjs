// What tests/secrets.mjs and tests/secrets_wrong.mjs share: the save they start from, the hands that turn a dial and
// knock on a door, and what they read off the page that the shared probe does not (docs/MANUAL_SECRETS_DESIGN.md).

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, READY_TIMEOUT_MS, sleep } from './harness.mjs';
import { DIAL_SETS } from '../../src/engine/Secrets.js';

/** The end of Chapter 1: Lucky and Phoenix, the dog, a bag with weed in it. Every secret but the door is open by then. */
export const START = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch02_start.json'), 'utf8'));

/** The dark squares on page 13 of the booklet. */
export const WANT_13 = [1, 4, 7, 10, 12];

/** Runs in the page. */
export function extraFn() {
  const s = window.__slime;
  const ui = s.services.ui;
  const eng = s.services.audio;
  const song = eng && eng.songs ? eng.songs.get('eight_fifty_one') : null;
  return {
    scene: s.scene(), top: ui.debugState().top, toast: ui.debugState().toast,
    music: eng ? eng.currentMusic ?? null : null, jukebox: s.settings.jukebox, heard: s.settings.heard.slice(),
    sfx: (window.__sfxLog || []).slice(), toasts: (window.__toastLog || []).slice(),
    blackouts: window.__blackouts || 0, dark: (window.__darkLog || []).slice(),
    song: song ? { bpm: song.bpm, loop: song.loop, channels: Object.keys(song.channels), duration: (song.order.length * song.beatsPerBar * 60) / song.bpm } : null,
    errors: s.lastErrors.length,
  };
}

/** Runs in the page: logs the toasts and the sounds, and which commands ran with the lights out. Safe to call twice. */
function installFn() {
  const s = window.__slime;
  const ui = s.services.ui;
  window.__toastLog = [];
  window.__sfxLog = [];
  window.__darkLog = window.__darkLog || [];
  if (!ui.__toastLogged) {
    const toast = ui.toast;
    ui.toast = function logged(text, ...rest) { window.__toastLog.push(String(text)); return toast.call(this, text, ...rest); };
    ui.__toastLogged = true;
  }
  const eng = s.services.audio;
  if (eng && !eng.__sfxLogged) {
    const sfx = eng.sfx;
    eng.sfx = function logged(name, ...rest) { window.__sfxLog.push(String(name)); return sfx.call(this, name, ...rest); };
    eng.__sfxLogged = true;
  }
}

/** Runs in the page, once a map is up: the runner says when the lights are out, and what was done in the dark. */
function watchDarkFn() {
  const ex = window.__slime.explore();
  if (!ex || !ex.runner) return false;
  const R = ex.runner.constructor.prototype;
  if (R.__darkWatched) return true;
  R.__darkWatched = true;
  window.__blackouts = 0;
  window.__darkDepth = 0;
  window.__darkLog = [];
  const blackout = R.cmd_blackout;
  R.cmd_blackout = async function watched(...a) { window.__blackouts += 1; window.__darkDepth += 1; try { return await blackout.apply(this, a); } finally { window.__darkDepth -= 1; } };
  for (const k of ['cmd_face', 'cmd_spawn']) {
    const f = R[k];
    R[k] = function watched(arg, ...rest) { window.__darkLog.push({ cmd: k.slice(4), who: (arg && (arg.who || arg.id)) || null, dark: window.__darkDepth > 0 }); return f.call(this, arg, ...rest); };
  }
  return true;
}

/** Runs in the page: knock on these steps of the next whole bar, by the window's own clock. */
function knockFn(steps) {
  const s = window.__slime;
  return new Promise((resolve) => {
    let bar = null;
    let info = null;
    const done = [];
    const tick = () => {
      const top = s.services.ui.debugState().top;
      if (!top || top.type !== 'knock' || top.state !== 'open') { resolve({ ...info, bar, pressed: done }); return; }
      const barMs = top.steps * top.stepMs;
      info = { steps: top.steps, stepMs: top.stepMs, window: top.window };
      if (bar === null) bar = Math.floor(top.t / barMs) + 1;
      const rel = top.t - bar * barMs;
      for (const st of steps) {
        const at = (st - 1) * top.stepMs;
        if (!done.includes(st) && rel >= at - 8 && rel <= at + 70) { done.push(st); s.services.input.simulate('confirm'); }
      }
      if (done.length === steps.length) { resolve({ ...info, bar, pressed: done }); return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

/** Everything the driver has shown as a toast since the last load. */
export const toasts = (d) => d.ev(() => (window.__toastLog || []).slice());

/** Stand where the band stands, face the dog, and initial the page the cursor is on. */
export const saveAt = (d, dog, label) => d.interact(dog.x, dog.y, label);

/**
 * The hands. `plan` is what the next secret window gets: { type: 'dial', value } turns the wheels to `value` and
 * enters it; { type: 'dial', cancel: true } leaves it; { type: 'knock', steps } knocks those steps of one bar;
 * { type: 'knock', wait: ms, steps } stands there first. With no plan the window is left, as any driver leaves it.
 */
export function makeSecrets(d) {
  const { ev, press } = d;
  const plan = [];
  const dials = [];
  const knocks = [];
  const x = () => ev(extraFn);
  const until = async (label, pred, timeout = 20_000, every = 30) => {
    const t0 = Date.now();
    let last = null;
    while (Date.now() - t0 < timeout) { last = await x(); if (pred(last)) return last; await sleep(every); }
    throw new Error(`timeout: ${label}; last=${JSON.stringify(last).slice(0, 600)}`);
  };
  const dialTop = async () => { const q = await x(); return q.top && q.top.type === 'dial' && q.top.state === 'open' ? q.top : null; };
  /** Turn the open dial's wheels to `value`, left to right, the short way round, then enter it. */
  const enter = async (value) => {
    let t = await dialTop();
    if (!t) throw new Error('enter: no dial is open');
    const chars = DIAL_SETS[t.set];
    const rec = { label: t.label, wheels: t.wheels, set: t.set, start: t.value, entered: null };
    const want = value.padEnd(t.wheels, chars[0] === ' ' ? ' ' : chars[0]).slice(0, t.wheels);
    for (let i = 0; i < t.wheels; i++) {
      for (let k = 0; k < t.wheels && t.cursor !== i; k++) { await press('right'); t = await dialTop(); }
      const to = chars.indexOf(want[i]);
      if (to < 0) throw new Error(`enter: "${want[i]}" is not on a ${t.set} wheel`);
      const from = chars.indexOf(t.raw[i]);
      const up = (to - from + chars.length) % chars.length;
      const key = up <= chars.length / 2 ? 'up' : 'down';
      for (let k = 0; k < (key === 'up' ? up : chars.length - up); k++) await press(key);
      t = await dialTop();
    }
    rec.entered = t.value;
    dials.push(rec);
    await d.shot(`secrets_dial_${t.label.toLowerCase().replace(/[^a-z]+/g, '_')}`, { freeze: false });
    await press('confirm');
    return rec;
  };
  d.onSecret = async (top) => {
    const step = plan.shift();
    if (!step) return false;
    if (top.type === 'dial' && step.type === 'dial') {
      if (step.cancel) { dials.push({ label: top.label, wheels: top.wheels, set: top.set, start: top.value, entered: null }); return false; }
      await enter(step.value);
      return true;
    }
    if (top.type === 'knock' && step.type === 'knock') {
      if (step.wait) {
        await sleep(step.wait);
        const q = await x();
        step.after = q.top && q.top.type === 'knock' ? { state: q.top.state, result: q.top.result, knocks: q.top.knocks } : null;
      }
      const r = await ev(knockFn, step.steps);
      knocks.push({ ...r, waited: step.after || null });
      // The bar is heard out, then the window closes on its own.
      await until('the knock is heard out', (q) => !q.top || q.top.type !== 'knock', 15_000);
      return true;
    }
    plan.unshift(step);
    return false;
  };
  /** Load the page and hang the logs on it. */
  const boot = async () => {
    const p = await d.boot();
    await ev(installFn);
    return p;
  };
  /** Load the page and stop on the title menu, untouched. */
  const title = async () => {
    await d.boot();
    await ev(installFn);
    return until('the title menu', (q) => q.scene === 'Title' && q.top && q.top.type === 'menu' && q.top.state === 'open' && q.top.labels[0] === 'New Game', READY_TIMEOUT_MS);
  };
  /** The open list's cursor to the row that reads `label`. */
  const rowTo = async (label) => {
    let q = await until(`a list with ${label}`, (r) => r.top && r.top.type === 'menu' && r.top.state === 'open' && r.top.labels.includes(label));
    for (let i = 0; i <= q.top.labels.length && q.top.labels[q.top.selected] !== label; i++) { await press('down'); q = await x(); }
    return q;
  };
  /** Once a map is up: start counting the dark. */
  const watchDark = () => ev(watchDarkFn);
  return { plan, dials, knocks, x, until, enter, boot, title, rowTo, watchDark };
}
