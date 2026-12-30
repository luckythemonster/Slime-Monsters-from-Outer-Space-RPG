/**
 * sfx.js — named sound-effect recipes (docs/ARCHITECTURE.md §7 + the Chapter 1
 * list in docs/design-proposals/design_feel.md "SFX list").
 *
 * Each recipe is `(synth, { when, volume, pitch, dest }) => durationSeconds`.
 * `when` is the absolute start time, `volume` a linear multiplier (1 = designed
 * level), `pitch` a frequency multiplier (1 = designed pitch). Recipes only use
 * Synth.tone / Synth.noise / Synth.drum so they work in any BaseAudioContext.
 */

import { makeDistortion } from './Synth.js';

const E = (attack, decay, sustain, release) => ({ attack, decay, sustain, release });

export const SFX = {
  /** Menu cursor move: tiny 25% pulse blip. */
  cursor(s, { when, volume, pitch, dest }) {
    s.tone({ wave: 'pulse', duty: 0.25, freq: 880 * pitch, when, duration: 0.03, volume: 0.35 * volume, env: E(0.001, 0.02, 0.6, 0.02), dest });
    return 0.06;
  },

  /** Confirm: two rising 50% pulse notes (C5 → G5). */
  confirm(s, { when, volume, pitch, dest }) {
    s.tone({ wave: 'pulse', duty: 0.5, freq: 523.25 * pitch, when, duration: 0.045, volume: 0.35 * volume, env: E(0.001, 0.03, 0.7, 0.02), dest });
    s.tone({ wave: 'pulse', duty: 0.5, freq: 783.99 * pitch, when: when + 0.05, duration: 0.09, volume: 0.35 * volume, env: E(0.001, 0.06, 0.6, 0.04), dest });
    return 0.18;
  },

  /** Cancel: falling 12.5% pulse (G4 → C4 with a slide). */
  cancel(s, { when, volume, pitch, dest }) {
    s.tone({ wave: 'pulse', duty: 0.125, freq: 392 * pitch, when, duration: 0.05, volume: 0.35 * volume, env: E(0.001, 0.03, 0.7, 0.02), dest });
    s.tone({ wave: 'pulse', duty: 0.125, freq: 261.63 * pitch, slideFrom: 392 * pitch, slideTime: 0.05, when: when + 0.055, duration: 0.09, volume: 0.3 * volume, env: E(0.001, 0.06, 0.5, 0.04), dest });
    return 0.19;
  },

  /** Typewriter blip: 14 ms 25% pulse. */
  text_blip(s, { when, volume, pitch, dest }) {
    s.tone({ wave: 'pulse', duty: 0.25, freq: 1320 * pitch, when, duration: 0.014, volume: 0.22 * volume, env: E(0.001, 0.01, 0.5, 0.012), dest });
    return 0.03;
  },

  /** Hit: low-passed noise thump + pitched-down triangle. */
  hit(s, { when, volume, pitch, dest }) {
    s.noise({ when, duration: 0.07, volume: 0.6 * volume, filter: { type: 'lowpass', freq: 1800 }, dest });
    s.tone({ wave: 'triangle', freq: 70 * pitch, slideFrom: 200 * pitch, slideTime: 0.07, when, duration: 0.08, volume: 0.7 * volume, env: E(0.001, 0.07, 0.2, 0.04), dest });
    return 0.13;
  },

  /** Critical hit: a hit plus a screaming pulse drop and a second noise crack. */
  crit(s, { when, volume, pitch, dest }) {
    SFX.hit(s, { when, volume: volume * 1.1, pitch, dest });
    s.tone({ wave: 'pulse', duty: 0.5, freq: 300 * pitch, slideFrom: 1200 * pitch, slideTime: 0.12, when, duration: 0.13, volume: 0.4 * volume, env: E(0.001, 0.1, 0.3, 0.05), dest });
    s.tone({ wave: 'pulse', duty: 0.25, freq: 450 * pitch, slideFrom: 1800 * pitch, slideTime: 0.12, when: when + 0.01, duration: 0.13, volume: 0.25 * volume, env: E(0.001, 0.1, 0.3, 0.05), dest });
    s.noise({ when: when + 0.06, duration: 0.15, volume: 0.45 * volume, filter: { type: 'highpass', freq: 3000 }, dest });
    return 0.26;
  },

  /** Miss: a whiff — band-passed noise sweeping down + a faint falling 12.5% pulse. */
  miss(s, { when, volume, pitch, dest }) {
    s.noise({ when, duration: 0.11, volume: 0.28 * volume, filter: { type: 'bandpass', freq: 1400 * pitch, freqTo: 350 * pitch, sweep: 0.11, Q: 1.5 }, env: E(0.02, 0.09, 0, 0.02), dest });
    s.tone({ wave: 'pulse', duty: 0.125, freq: 330 * pitch, slideFrom: 700 * pitch, slideTime: 0.1, when, duration: 0.1, volume: 0.18 * volume, env: E(0.01, 0.08, 0.3, 0.03), dest });
    return 0.15;
  },

  /** Squelch: wet downward pitch blip (fast-vibrato pulse 900 → 120 Hz + lowpassed noise). */
  squelch(s, { when, volume, pitch, dest }) {
    s.tone({ wave: 'pulse', duty: 0.5, freq: 120 * pitch, slideFrom: 900 * pitch, slideTime: 0.15, when, duration: 0.16, volume: 0.42 * volume, env: E(0.004, 0.1, 0.5, 0.04), vibrato: { rate: 30, depth: 60 }, dest });
    s.tone({ wave: 'triangle', freq: 60 * pitch, slideFrom: 300 * pitch, slideTime: 0.16, when: when + 0.01, duration: 0.15, volume: 0.3 * volume, env: E(0.004, 0.1, 0.4, 0.04), dest });
    s.noise({ when, duration: 0.12, volume: 0.22 * volume, filter: { type: 'lowpass', freq: 1200 * pitch, freqTo: 300 * pitch, sweep: 0.12 }, dest });
    return 0.22;
  },

  /** Slime pop: sine chirp down + click. */
  slime_pop(s, { when, volume, pitch, dest }) {
    s.tone({ wave: 'sine', freq: 180 * pitch, slideFrom: 600 * pitch, slideTime: 0.045, when, duration: 0.045, volume: 0.5 * volume, env: E(0.001, 0.04, 0.3, 0.02), dest });
    s.noise({ when, duration: 0.012, volume: 0.3 * volume, filter: { type: 'lowpass', freq: 3000 }, dest });
    return 0.08;
  },

  /** KRAAANG: big distorted E power chord — six detuned pulses + noise through a wave shaper, 600 ms. */
  kraaang(s, { when, volume, pitch, dest }) {
    const ctx = s.ctx;
    const out = ctx.createGain();
    out.gain.value = 0.55 * volume;
    out.connect(dest || s.dest);
    const shaper = makeDistortion(ctx, 60, out);
    const env = E(0.003, 0.35, 0.4, 0.1);
    const chord = [82.41, 123.47, 164.81]; // E2 B2 E3
    let last = null;
    for (const f of chord) {
      for (const det of [-8, 8]) {
        last = s.tone({ wave: 'pulse', duty: 0.5, freq: f * pitch, slideFrom: f * pitch * 0.94, slideTime: 0.04, when, duration: 0.5, volume: 0.28, env, detune: det, vibrato: { rate: 5.5, depth: 12, delay: 0.2 }, dest: shaper });
      }
    }
    s.tone({ wave: 'sawtooth', freq: 41.2 * pitch, when, duration: 0.45, volume: 0.25, env, dest: shaper });
    s.noise({ when, duration: 0.09, volume: 0.5, filter: { type: 'highpass', freq: 2000 }, dest: shaper });
    if (last) last.onended = () => { try { shaper.disconnect(); out.disconnect(); } catch (_) { /* noop */ } };
    return 0.65;
  },

  /** Level up: fast major arpeggio climbing two octaves, echoed by a quieter 25% pulse, landing on a held top note. */
  level_up(s, { when, volume, pitch, dest }) {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98]; // C5 E5 G5 C6 E6 G6
    notes.forEach((f, i) => {
      const t = when + i * 0.06;
      s.tone({ wave: 'pulse', duty: 0.5, freq: f * pitch, when: t, duration: 0.05, volume: 0.32 * volume, env: E(0.001, 0.03, 0.7, 0.03), dest });
      s.tone({ wave: 'pulse', duty: 0.25, freq: f * pitch, when: t + 0.09, duration: 0.04, volume: 0.14 * volume, env: E(0.001, 0.03, 0.6, 0.03), dest });
    });
    s.tone({ wave: 'pulse', duty: 0.5, freq: 2093 * pitch, when: when + 0.36, duration: 0.28, volume: 0.3 * volume, env: E(0.002, 0.08, 0.7, 0.08), vibrato: { rate: 6, depth: 20, delay: 0.08 }, dest });
    s.tone({ wave: 'triangle', freq: 1046.5 * pitch, when: when + 0.36, duration: 0.28, volume: 0.25 * volume, env: E(0.002, 0.08, 0.7, 0.08), dest });
    return 0.75;
  },

  /** Item get: two quick notes then a bright held third (C6 E6 G6). */
  item(s, { when, volume, pitch, dest }) {
    s.tone({ wave: 'pulse', duty: 0.5, freq: 1046.5 * pitch, when, duration: 0.05, volume: 0.3 * volume, env: E(0.001, 0.03, 0.7, 0.02), dest });
    s.tone({ wave: 'pulse', duty: 0.5, freq: 1318.5 * pitch, when: when + 0.055, duration: 0.05, volume: 0.3 * volume, env: E(0.001, 0.03, 0.7, 0.02), dest });
    s.tone({ wave: 'pulse', duty: 0.5, freq: 1567.98 * pitch, when: when + 0.11, duration: 0.16, volume: 0.3 * volume, env: E(0.001, 0.05, 0.7, 0.06), dest });
    s.tone({ wave: 'triangle', freq: 783.99 * pitch, when: when + 0.11, duration: 0.16, volume: 0.25 * volume, env: E(0.001, 0.05, 0.7, 0.06), dest });
    return 0.34;
  },

  /** Door: low thud + wood knock + a creaky rising 12.5% pulse. */
  door(s, { when, volume, pitch, dest }) {
    s.tone({ wave: 'triangle', freq: 95 * pitch, slideFrom: 140 * pitch, slideTime: 0.05, when, duration: 0.09, volume: 0.6 * volume, env: E(0.001, 0.08, 0.2, 0.04), dest });
    s.noise({ when, duration: 0.06, volume: 0.3 * volume, filter: { type: 'lowpass', freq: 800 }, dest });
    s.tone({ wave: 'pulse', duty: 0.125, freq: 520 * pitch, slideFrom: 240 * pitch, slideTime: 0.18, when: when + 0.06, duration: 0.18, volume: 0.14 * volume, env: E(0.02, 0.1, 0.6, 0.04), vibrato: { rate: 18, depth: 40 }, dest });
    return 0.3;
  },

  /** Sneeze: tiny two-part noise burst — "ah" (rising band-pass) then "choo" (bright burst + falling pulse). */
  sneeze(s, { when, volume, pitch, dest }) {
    s.noise({ when, duration: 0.09, volume: 0.18 * volume, filter: { type: 'bandpass', freq: 1400 * pitch, freqTo: 2600 * pitch, sweep: 0.09, Q: 2 }, env: E(0.03, 0.06, 0, 0.02), dest });
    const t = when + 0.14;
    s.noise({ when: t, duration: 0.09, volume: 0.45 * volume, filter: { type: 'highpass', freq: 2500 }, dest });
    s.tone({ wave: 'pulse', duty: 0.25, freq: 280 * pitch, slideFrom: 900 * pitch, slideTime: 0.08, when: t, duration: 0.08, volume: 0.28 * volume, env: E(0.001, 0.06, 0.3, 0.03), dest });
    return 0.3;
  },

  /** Guitar feedback: a 50% pulse swelling up a fifth and a half with vibrato, plus a distorted saw harmonic. */
  feedback(s, { when, volume, pitch, dest }) {
    const ctx = s.ctx;
    const out = ctx.createGain();
    out.gain.value = 0.5 * volume;
    out.connect(dest || s.dest);
    const shaper = makeDistortion(ctx, 30, out);
    const last = s.tone({ wave: 'pulse', duty: 0.5, freq: 2400 * pitch, slideFrom: 700 * pitch, slideTime: 0.38, when, duration: 0.45, volume: 0.5, env: E(0.05, 0.15, 0.8, 0.08), vibrato: { rate: 7, depth: 50, delay: 0.1 }, dest: shaper });
    s.tone({ wave: 'sawtooth', freq: 3600 * pitch, slideFrom: 1050 * pitch, slideTime: 0.38, when: when + 0.02, duration: 0.42, volume: 0.25, env: E(0.08, 0.15, 0.7, 0.08), vibrato: { rate: 7, depth: 50, delay: 0.1 }, dest: shaper });
    last.onended = () => { try { shaper.disconnect(); out.disconnect(); } catch (_) { /* noop */ } };
    return 0.56;
  },

  /** Drum hit (Ryan's attack): kick + snare together. */
  drum_hit(s, { when, volume, dest }) {
    s.drum('kick', { when, volume: 1.1 * volume, dest });
    s.drum('snare', { when, volume: 1.1 * volume, dest });
    return 0.2;
  },

  /** Cymbal: the crash drum. */
  cymbal(s, { when, volume, dest }) {
    s.drum('crash', { when, volume: 1.0 * volume, dest });
    return 0.7;
  },

  /** KO: a two-octave downward slide on two detuned pulses, ending in a low thud. */
  ko(s, { when, volume, pitch, dest }) {
    s.tone({ wave: 'pulse', duty: 0.5, freq: 82.41 * pitch, slideFrom: 329.63 * pitch, slideTime: 0.42, when, duration: 0.42, volume: 0.38 * volume, env: E(0.004, 0.2, 0.6, 0.06), dest });
    s.tone({ wave: 'pulse', duty: 0.25, freq: 82.41 * pitch, slideFrom: 329.63 * pitch, slideTime: 0.42, when, duration: 0.42, volume: 0.22 * volume, env: E(0.004, 0.2, 0.6, 0.06), detune: 10, dest });
    s.noise({ when: when + 0.4, duration: 0.12, volume: 0.35 * volume, filter: { type: 'lowpass', freq: 600 }, dest });
    return 0.55;
  },

  /** Flee: three rising sawtooth zips with hats (scrambling feet). */
  flee(s, { when, volume, pitch, dest }) {
    for (let i = 0; i < 3; i++) {
      const t = when + i * 0.09;
      s.tone({ wave: 'sawtooth', freq: 1400 * pitch, slideFrom: 250 * pitch, slideTime: 0.07, when: t, duration: 0.07, volume: 0.28 * volume, env: E(0.002, 0.04, 0.6, 0.02), dest });
      s.drum('hat', { when: t, volume: 0.8 * volume, dest });
    }
    return 0.32;
  },

  /** Save: gentle triangle triad rising to a held C6 with vibrato, doubled an octave up by a soft 12.5% pulse. */
  save(s, { when, volume, pitch, dest }) {
    const notes = [523.25, 659.25, 783.99]; // C5 E5 G5
    notes.forEach((f, i) => {
      s.tone({ wave: 'triangle', freq: f * pitch, when: when + i * 0.08, duration: 0.075, volume: 0.45 * volume, env: E(0.002, 0.04, 0.8, 0.03), dest });
    });
    const t = when + 0.24;
    s.tone({ wave: 'triangle', freq: 1046.5 * pitch, when: t, duration: 0.3, volume: 0.45 * volume, env: E(0.002, 0.1, 0.7, 0.1), vibrato: { rate: 5, depth: 25, delay: 0.08 }, dest });
    s.tone({ wave: 'pulse', duty: 0.125, freq: 2093 * pitch, when: t, duration: 0.3, volume: 0.12 * volume, env: E(0.01, 0.1, 0.7, 0.1), vibrato: { rate: 5, depth: 25, delay: 0.08 }, dest });
    return 0.66;
  },

  // ---------------------------------------------------------------------------
  // Chapter 1 additions (design_feel.md "SFX list" + design_systems.md). Every
  // recipe starts at `when` and is silent by the duration it returns.
  // ---------------------------------------------------------------------------

  /** Caption tick: triangle C5, 10 ms, volume 0.2. */
  caption_tick(s, { when, volume, pitch, dest }) {
    s.tone({ wave: 'triangle', freq: 523.25 * pitch, when, duration: 0.01, volume: 0.2 * volume, env: E(0.001, 0.008, 0.5, 0.012), dest });
    return 0.04;
  },

  /** Count click: 10 ms of band-passed noise at 0.5 (a stick click). */
  count_click(s, { when, volume, pitch, dest }) {
    s.noise({ when, duration: 0.01, volume: 0.5 * volume, filter: { type: 'bandpass', freq: 3200 * pitch, Q: 1.2 }, dest });
    s.tone({ wave: 'triangle', freq: 1500 * pitch, when, duration: 0.006, volume: 0.2 * volume, env: E(0.001, 0.005, 0.3, 0.01), dest });
    return 0.05;
  },

  /** Stick click (count-in): the NES short-noise "tick" plus a wooden triangle blip. */
  stick_click(s, { when, volume, pitch, dest }) {
    s.noise({ mode: 'short', playbackRate: 2.5 * pitch, when, duration: 0.012, volume: 0.35 * volume, filter: { type: 'bandpass', freq: 4000, Q: 1 }, dest });
    s.tone({ wave: 'triangle', freq: 1200 * pitch, slideFrom: 1800 * pitch, slideTime: 0.01, when, duration: 0.01, volume: 0.3 * volume, env: E(0.001, 0.008, 0.3, 0.012), dest });
    return 0.05;
  },

  /** Eject: a 50 % pulse buzz on A2 for 200 ms, then a 500 ms noise swell as the pod fires. */
  eject(s, { when, volume, pitch, dest }) {
    s.tone({ wave: 'pulse', duty: 0.5, freq: 110 * pitch, when, duration: 0.2, volume: 0.35 * volume, env: E(0.004, 0.05, 0.8, 0.03), vibrato: { rate: 28, depth: 30 }, dest });
    s.noise({ when: when + 0.2, duration: 0.5, volume: 0.5 * volume, filter: { type: 'lowpass', freq: 700, freqTo: 5000, sweep: 0.45 }, env: E(0.3, 0.2, 0, 0.05), dest });
    return 0.8;
  },

  /** Static burst: 350 ms of white noise gated on/off every two frames (33 ms). */
  static_burst(s, { when, volume, dest }) {
    for (let i = 0; i < 6; i++) {
      s.noise({ when: when + i * 0.066, duration: 0.03, volume: 0.4 * volume, filter: { type: 'highpass', freq: 1500 }, env: E(0.001, 0.005, 1, 0.004), dest });
    }
    return 0.42;
  },

  /** Crash (the pod lands): 400 ms noise + a C1 triangle thump; the game adds a 6 px shake. */
  crash(s, { when, volume, pitch, dest }) {
    s.noise({ when, duration: 0.4, volume: 0.65 * volume, filter: { type: 'lowpass', freq: 6000, freqTo: 800, sweep: 0.4 }, dest });
    s.tone({ wave: 'triangle', freq: 32.7 * pitch, slideFrom: 110 * pitch, slideTime: 0.06, when, duration: 0.3, volume: 0.6 * volume, env: E(0.001, 0.25, 0.3, 0.05), dest });
    s.tone({ wave: 'triangle', freq: 65.4 * pitch, slideFrom: 220 * pitch, slideTime: 0.06, when, duration: 0.18, volume: 0.3 * volume, env: E(0.001, 0.15, 0.2, 0.04), dest });
    return 0.55;
  },

  /** Fall whistle (Lucky drops into the alley): a cartoon slide whistle, sine C7 → C5 over 0.9 s with a light vibrato, shadowed an octave down by a soft 12.5 % pulse. */
  fall_whistle(s, { when, volume, pitch, dest }) {
    s.tone({ wave: 'sine', freq: 523.25 * pitch, slideFrom: 2093 * pitch, slideTime: 0.9, when, duration: 0.9, volume: 0.3 * volume, env: E(0.03, 0.1, 0.9, 0.04), vibrato: { rate: 9, depth: 20 }, dest });
    s.tone({ wave: 'pulse', duty: 0.125, freq: 261.63 * pitch, slideFrom: 1046.5 * pitch, slideTime: 0.9, when, duration: 0.9, volume: 0.07 * volume, env: E(0.03, 0.1, 0.9, 0.04), dest });
    return 0.95;
  },

  /** Pedal stomp: a triangle thump and a pulse click, 30 ms. */
  pedal_stomp(s, { when, volume, pitch, dest }) {
    s.tone({ wave: 'triangle', freq: 60 * pitch, slideFrom: 130 * pitch, slideTime: 0.03, when, duration: 0.04, volume: 0.6 * volume, env: E(0.001, 0.035, 0.2, 0.02), dest });
    s.tone({ wave: 'pulse', duty: 0.25, freq: 2000 * pitch, when, duration: 0.008, volume: 0.25 * volume, env: E(0.001, 0.006, 0.3, 0.01), dest });
    s.noise({ when, duration: 0.015, volume: 0.25 * volume, filter: { type: 'lowpass', freq: 2000 }, dest });
    return 0.09;
  },

  /** Coffee spill: a low 400 ms "pour" of band-passed noise with three glugs. */
  coffee_spill(s, { when, volume, pitch, dest }) {
    s.noise({ when, duration: 0.4, volume: 0.24 * volume, filter: { type: 'bandpass', freq: 1400 * pitch, freqTo: 500 * pitch, sweep: 0.4, Q: 1 }, env: E(0.05, 0.32, 0, 0.03), dest });
    for (let i = 0; i < 3; i++) {
      s.tone({ wave: 'sine', freq: 150 * pitch, slideFrom: 320 * pitch, slideTime: 0.05, when: when + 0.08 + i * 0.11, duration: 0.05, volume: 0.25 * volume, env: E(0.004, 0.04, 0.3, 0.02), dest });
    }
    return 0.5;
  },

  /** Sparks: eight 20 ms 12.5 % pulse notes between C7 and C8 (a fixed "random" table so renders repeat). */
  sparks(s, { when, volume, pitch, dest }) {
    const freqs = [2093, 3136, 2637, 3951, 2349, 3520, 2794, 4186];
    freqs.forEach((f, i) => {
      s.tone({ wave: 'pulse', duty: 0.125, freq: f * pitch, when: when + i * 0.025, duration: 0.02, volume: 0.28 * volume, env: E(0.001, 0.012, 0.5, 0.01), dest });
      s.noise({ when: when + i * 0.025, duration: 0.008, volume: 0.15 * volume, filter: { type: 'highpass', freq: 6000 }, dest });
    });
    return 0.25;
  },

  /** Roof peel: two seconds of rising noise plus a triangle sliding C3 → C5 ("exactly like a sardine can"). */
  roof_peel(s, { when, volume, pitch, dest }) {
    s.noise({ when, duration: 2.0, volume: 0.45 * volume, filter: { type: 'bandpass', freq: 500, freqTo: 3200, sweep: 1.9, Q: 0.8 }, env: E(1.6, 0.3, 0, 0.1), dest });
    s.tone({ wave: 'triangle', freq: 523.25 * pitch, slideFrom: 130.81 * pitch, slideTime: 1.9, when, duration: 1.9, volume: 0.35 * volume, env: E(0.3, 0.3, 0.8, 0.1), vibrato: { rate: 7, depth: 30, delay: 0.5 }, dest });
    s.noise({ mode: 'short', playbackRate: 0.5, rateTo: 1.8, rateTime: 1.9, when, duration: 1.9, volume: 0.1 * volume, filter: { type: 'bandpass', freq: 2500, Q: 2 }, env: E(1.2, 0.6, 0, 0.1), dest });
    return 2.1;
  },

  /** Wall blow: `crash` + `sparks` + a sub thump ("The walls blow outward."). */
  wall_blow(s, { when, volume, pitch, dest }) {
    SFX.crash(s, { when, volume, pitch, dest });
    SFX.sparks(s, { when: when + 0.05, volume: volume * 0.9, pitch, dest });
    s.tone({ wave: 'sine', freq: 45 * pitch, slideFrom: 120 * pitch, slideTime: 0.08, when, duration: 0.4, volume: 0.5 * volume, env: E(0.002, 0.3, 0.3, 0.08), dest });
    return 0.6;
  },

  /** Mohawk pop: a cork — 50 % pulse C5 → G5 in 30 ms with a click. */
  mohawk_pop(s, { when, volume, pitch, dest }) {
    s.tone({ wave: 'pulse', duty: 0.5, freq: 783.99 * pitch, slideFrom: 523.25 * pitch, slideTime: 0.03, when, duration: 0.03, volume: 0.35 * volume, env: E(0.001, 0.02, 0.6, 0.02), dest });
    s.noise({ when, duration: 0.008, volume: 0.3 * volume, filter: { type: 'lowpass', freq: 3500 }, dest });
    return 0.08;
  },

  /** Intercom buzz: a 12.5 % pulse on A3 at 0.1 with a mains-rate buzz (2 s version; retrigger while Dad talks). */
  intercom_buzz(s, { when, volume, pitch, dest }) {
    s.tone({ wave: 'pulse', duty: 0.125, freq: 220 * pitch, when, duration: 2.0, volume: 0.1 * volume, env: E(0.02, 0.05, 1, 0.05), vibrato: { rate: 50, depth: 8 }, dest });
    s.tone({ wave: 'pulse', duty: 0.125, freq: 220 * pitch, when, duration: 2.0, volume: 0.05 * volume, env: E(0.02, 0.05, 1, 0.05), detune: 7, dest });
    s.noise({ when, duration: 2.0, volume: 0.03 * volume, filter: { type: 'highpass', freq: 3000 }, env: E(0.02, 0.05, 1, 0.05), dest });
    return 2.1;
  },

  /** Glitch (the billboard): three 20 ms noise bursts and a pulse at three "random" pitches. */
  glitch(s, { when, volume, pitch, dest }) {
    const freqs = [1760, 932, 2489];
    freqs.forEach((f, i) => {
      s.noise({ when: when + i * 0.04, duration: 0.02, volume: 0.4 * volume, filter: { type: 'highpass', freq: 2000 }, dest });
      s.tone({ wave: 'pulse', duty: 0.5, freq: f * pitch, when: when + i * 0.04 + 0.01, duration: 0.02, volume: 0.25 * volume, env: E(0.001, 0.01, 0.6, 0.01), dest });
    });
    return 0.16;
  },

  /** Thud (a caption card lands): triangle C2 for 60 ms plus 20 ms of noise. */
  thud(s, { when, volume, pitch, dest }) {
    s.tone({ wave: 'triangle', freq: 65.41 * pitch, slideFrom: 130 * pitch, slideTime: 0.03, when, duration: 0.06, volume: 0.6 * volume, env: E(0.001, 0.05, 0.3, 0.03), dest });
    s.noise({ when, duration: 0.02, volume: 0.35 * volume, filter: { type: 'lowpass', freq: 1200 }, dest });
    return 0.12;
  },

  /** Door slam: 120 ms of noise at 0.8 and a C2 triangle for 100 ms; the game adds a 2 px shake. */
  door_slam(s, { when, volume, pitch, dest }) {
    s.noise({ when, duration: 0.12, volume: 0.6 * volume, filter: { type: 'lowpass', freq: 2500, freqTo: 500, sweep: 0.12 }, dest });
    s.tone({ wave: 'triangle', freq: 65.41 * pitch, slideFrom: 100 * pitch, slideTime: 0.04, when, duration: 0.1, volume: 0.65 * volume, env: E(0.001, 0.08, 0.3, 0.05), dest });
    return 0.25;
  },

  /** Unplug (POP!): a 50 % pulse C4 for 20 ms over 15 ms of noise, with a sine pop underneath. */
  unplug(s, { when, volume, pitch, dest }) {
    s.tone({ wave: 'pulse', duty: 0.5, freq: 261.63 * pitch, when, duration: 0.02, volume: 0.35 * volume, env: E(0.001, 0.015, 0.4, 0.015), dest });
    s.noise({ when, duration: 0.015, volume: 0.4 * volume, filter: { type: 'lowpass', freq: 4000 }, dest });
    s.tone({ wave: 'sine', freq: 60 * pitch, slideFrom: 180 * pitch, slideTime: 0.04, when, duration: 0.045, volume: 0.45 * volume, env: E(0.001, 0.04, 0.3, 0.02), dest });
    return 0.1;
  },

  /** pop-pop-pop: three slime pops 70 ms apart, each a little higher. */
  pop_x3(s, { when, volume, pitch, dest }) {
    for (let i = 0; i < 3; i++) SFX.slime_pop(s, { when: when + i * 0.07, volume, pitch: pitch * (1 + i * 0.12), dest });
    return 0.3;
  },

  /** Amp hum: 60 Hz sawtooth + 120 Hz sine with a little hiss, 1.2 s. */
  amp_hum(s, { when, volume, pitch, dest }) {
    s.tone({ wave: 'sawtooth', freq: 60 * pitch, when, duration: 1.2, volume: 0.12 * volume, env: E(0.1, 0.1, 1, 0.1), dest });
    s.tone({ wave: 'sine', freq: 120 * pitch, when, duration: 1.2, volume: 0.08 * volume, env: E(0.1, 0.1, 1, 0.1), dest });
    s.noise({ when, duration: 1.2, volume: 0.02 * volume, filter: { type: 'highpass', freq: 4000 }, env: E(0.1, 0.1, 1, 0.1), dest });
    return 1.35;
  },

  /** KRATHOOM: a bigger, longer KRAAANG — the distorted chord with an E1 sub drop, 1.2 s. */
  krathoom(s, { when, volume, pitch, dest }) {
    const ctx = s.ctx;
    const out = ctx.createGain();
    out.gain.value = 0.55 * volume;
    out.connect(dest || s.dest);
    const shaper = makeDistortion(ctx, 80, out);
    const env = E(0.005, 0.7, 0.35, 0.2);
    const chord = [82.41, 123.47, 164.81, 246.94]; // E2 B2 E3 B3
    let last = null;
    for (const f of chord) {
      for (const det of [-10, 10]) {
        last = s.tone({ wave: 'pulse', duty: 0.5, freq: f * pitch, slideFrom: f * pitch * 0.9, slideTime: 0.06, when, duration: 1.0, volume: 0.24, env, detune: det, vibrato: { rate: 5, depth: 18, delay: 0.3 }, dest: shaper });
      }
    }
    s.tone({ wave: 'sawtooth', freq: 41.2 * pitch, when, duration: 0.9, volume: 0.3, env, dest: shaper });
    s.tone({ wave: 'sine', freq: 30 * pitch, slideFrom: 82 * pitch, slideTime: 0.3, when, duration: 0.8, volume: 0.5 * volume, env: E(0.005, 0.6, 0.3, 0.15), dest });
    s.noise({ when, duration: 0.2, volume: 0.5, filter: { type: 'highpass', freq: 1500 }, dest: shaper });
    s.noise({ when: when + 0.02, duration: 0.5, volume: 0.3 * volume, filter: { type: 'lowpass', freq: 900 }, dest });
    if (last) last.onended = () => { try { shaper.disconnect(); out.disconnect(); } catch (_) { /* noop */ } };
    return 1.4;
  },

  /** DOOM: a 40 Hz sub-bass thump with a noise tail (the first word of The Eternity). */
  doom(s, { when, volume, pitch, dest }) {
    s.tone({ wave: 'sine', freq: 40 * pitch, slideFrom: 90 * pitch, slideTime: 0.08, when, duration: 0.45, volume: 0.7 * volume, env: E(0.002, 0.3, 0.3, 0.15), dest });
    s.tone({ wave: 'triangle', freq: 80 * pitch, slideFrom: 180 * pitch, slideTime: 0.08, when, duration: 0.3, volume: 0.3 * volume, env: E(0.002, 0.25, 0.2, 0.1), dest });
    s.noise({ when, duration: 0.5, volume: 0.3 * volume, filter: { type: 'lowpass', freq: 500 }, env: E(0.005, 0.5, 0, 0.05), dest });
    return 0.7;
  },

  /** CRACK: a sharp noise crack over a 50 Hz thump with a noise tail (the roof). */
  crack(s, { when, volume, pitch, dest }) {
    s.noise({ when, duration: 0.018, volume: 0.6 * volume, filter: { type: 'highpass', freq: 1800 }, dest });
    s.tone({ wave: 'sine', freq: 50 * pitch, slideFrom: 140 * pitch, slideTime: 0.05, when, duration: 0.35, volume: 0.6 * volume, env: E(0.002, 0.25, 0.3, 0.12), dest });
    s.tone({ wave: 'triangle', freq: 100 * pitch, slideFrom: 300 * pitch, slideTime: 0.04, when, duration: 0.2, volume: 0.25 * volume, env: E(0.002, 0.15, 0.2, 0.08), dest });
    s.noise({ when: when + 0.01, duration: 0.4, volume: 0.25 * volume, filter: { type: 'bandpass', freq: 900, Q: 0.8 }, env: E(0.005, 0.4, 0, 0.05), dest });
    return 0.6;
  },

  /** THUD (the word): a 30 Hz sub-bass thump with a noise tail (the walls). */
  thud_word(s, { when, volume, pitch, dest }) {
    s.tone({ wave: 'sine', freq: 30 * pitch, slideFrom: 80 * pitch, slideTime: 0.1, when, duration: 0.5, volume: 0.75 * volume, env: E(0.002, 0.35, 0.3, 0.18), dest });
    s.tone({ wave: 'triangle', freq: 60 * pitch, slideFrom: 160 * pitch, slideTime: 0.1, when, duration: 0.35, volume: 0.3 * volume, env: E(0.002, 0.3, 0.2, 0.1), dest });
    s.noise({ when, duration: 0.6, volume: 0.28 * volume, filter: { type: 'lowpass', freq: 400 }, env: E(0.005, 0.6, 0, 0.05), dest });
    return 0.8;
  },

  /** Van keys: a jingle of metallic clicks and high triangle pings in two clusters. */
  van_keys(s, { when, volume, pitch, dest }) {
    const pings = [3200, 4100, 2900, 3700, 4500];
    [0, 0.25].forEach((off, c) => {
      pings.forEach((f, i) => {
        const t = when + off + i * 0.04 + c * 0.01;
        s.noise({ mode: 'short', playbackRate: 1.5 + i * 0.3, when: t, duration: 0.012, volume: 0.18 * volume, filter: { type: 'bandpass', freq: 6000, Q: 1.5 }, dest });
        s.tone({ wave: 'triangle', freq: f * pitch * (c ? 1.06 : 1), when: t, duration: 0.015, volume: 0.22 * volume, env: E(0.001, 0.012, 0.3, 0.02), dest });
      });
    });
    return 0.5;
  },

  /** Tear (the UI frame rips): a short noise zip plus a 12.5 % pulse zip down. */
  tear(s, { when, volume, pitch, dest }) {
    s.noise({ when, duration: 0.09, volume: 0.4 * volume, filter: { type: 'bandpass', freq: 2500 * pitch, freqTo: 600 * pitch, sweep: 0.08, Q: 1.2 }, dest });
    s.tone({ wave: 'pulse', duty: 0.125, freq: 300 * pitch, slideFrom: 1200 * pitch, slideTime: 0.08, when, duration: 0.08, volume: 0.15 * volume, env: E(0.001, 0.06, 0.3, 0.02), dest });
    return 0.14;
  },

  /** Punk up (the meter fills a segment): two quick 25 % pulse notes E6 → B6 with a triangle ping. */
  toon_up(s, { when, volume, pitch, dest }) {
    s.tone({ wave: 'pulse', duty: 0.25, freq: 1318.5 * pitch, when, duration: 0.04, volume: 0.3 * volume, env: E(0.001, 0.03, 0.6, 0.02), dest });
    s.tone({ wave: 'pulse', duty: 0.25, freq: 1975.5 * pitch, when: when + 0.045, duration: 0.06, volume: 0.3 * volume, env: E(0.001, 0.04, 0.6, 0.03), dest });
    s.tone({ wave: 'triangle', freq: 987.77 * pitch, when: when + 0.045, duration: 0.06, volume: 0.25 * volume, env: E(0.001, 0.04, 0.6, 0.03), dest });
    return 0.15;
  },

  /** Gears (the garage door): six 20 ms noise clicks 80 ms apart; a pulse click whose pitch falls, then rises. */
  gears(s, { when, volume, pitch, dest }) {
    const clicks = [900, 700, 520, 520, 700, 900];
    clicks.forEach((f, i) => {
      const t = when + i * 0.08;
      s.noise({ mode: 'short', playbackRate: 0.6 * pitch, when: t, duration: 0.02, volume: 0.3 * volume, filter: { type: 'bandpass', freq: 1800, Q: 1 }, dest });
      s.tone({ wave: 'pulse', duty: 0.25, freq: f * pitch, when: t, duration: 0.015, volume: 0.18 * volume, env: E(0.001, 0.01, 0.4, 0.012), dest });
    });
    s.tone({ wave: 'pulse', duty: 0.25, freq: 90 * pitch, when, duration: 0.46, volume: 0.12 * volume, env: E(0.01, 0.05, 0.8, 0.04), vibrato: { rate: 18, depth: 50 }, dest });
    return 0.55;
  },

  /** Splash (the mohawk lands in a beer): low-passed noise swept down with four falling droplet chirps. */
  splash(s, { when, volume, pitch, dest }) {
    s.noise({ when, duration: 0.3, volume: 0.45 * volume, filter: { type: 'lowpass', freq: 3000 * pitch, freqTo: 1200 * pitch, sweep: 0.3 }, env: E(0.01, 0.28, 0, 0.03), dest });
    for (let i = 0; i < 4; i++) {
      s.tone({ wave: 'sine', freq: 400 * pitch, slideFrom: 900 * pitch, slideTime: 0.03, when: when + 0.03 + i * 0.05, duration: 0.03, volume: 0.15 * volume, env: E(0.002, 0.025, 0.3, 0.02), dest });
    }
    return 0.4;
  },

  /** Phone ring: two 400 ms rings of an old bell — a 25 % pulse trilling A5/B5 every 40 ms over a metallic bed. */
  phone_ring(s, { when, volume, pitch, dest }) {
    for (let ring = 0; ring < 2; ring++) {
      const start = when + ring * 0.45;
      for (let i = 0; i < 10; i++) {
        const f = (i % 2 ? 987.77 : 880) * pitch; // B5 / A5
        s.tone({ wave: 'pulse', duty: 0.25, freq: f, when: start + i * 0.04, duration: 0.035, volume: 0.22 * volume, env: E(0.002, 0.02, 0.7, 0.01), dest });
      }
      s.noise({ mode: 'short', playbackRate: 2.2 * pitch, when: start, duration: 0.4, volume: 0.05 * volume, filter: { type: 'bandpass', freq: 5000, Q: 2 }, env: E(0.005, 0.1, 0.8, 0.05), dest });
    }
    return 0.95;
  },

  /** Click (UI): 6 ms of bright noise and a triangle tick. */
  click(s, { when, volume, pitch, dest }) {
    s.noise({ when, duration: 0.006, volume: 0.4 * volume, filter: { type: 'highpass', freq: 3000 }, dest });
    s.tone({ wave: 'triangle', freq: 2000 * pitch, when, duration: 0.008, volume: 0.25 * volume, env: E(0.001, 0.006, 0.3, 0.01), dest });
    return 0.04;
  },

  /** Drone whine (the Vanguard drone): a 12.5 % pulse on E6 with an 8 Hz vibrato for 800 ms, rising a little, with a thin sawtooth under it. */
  drone_whine(s, { when, volume, pitch, dest }) {
    s.tone({ wave: 'pulse', duty: 0.125, freq: 1318.5 * pitch, slideFrom: 1174.7 * pitch, slideTime: 0.5, when, duration: 0.8, volume: 0.2 * volume, env: E(0.04, 0.1, 0.85, 0.08), vibrato: { rate: 8, depth: 45 }, dest });
    s.tone({ wave: 'sawtooth', freq: 659.26 * pitch, slideFrom: 587.33 * pitch, slideTime: 0.5, when, duration: 0.8, volume: 0.07 * volume, env: E(0.04, 0.1, 0.85, 0.08), vibrato: { rate: 8, depth: 45 }, dest });
    return 0.9;
  },

  /** Power chord (the first chord at Palmer's): E5 chord on three pulses through light distortion, slid into, 0.5 s. */
  power_chord(s, { when, volume, pitch, dest }) {
    const ctx = s.ctx;
    const out = ctx.createGain();
    out.gain.value = 0.5 * volume;
    out.connect(dest || s.dest);
    const shaper = makeDistortion(ctx, 18, out);
    const env = E(0.003, 0.2, 0.6, 0.1);
    let last = null;
    for (const f of [164.81, 246.94, 329.63]) { // E3 B3 E4
      last = s.tone({ wave: 'pulse', duty: 0.5, freq: f * pitch, slideFrom: f * pitch * 0.95, slideTime: 0.03, when, duration: 0.45, volume: 0.3, env, vibrato: { rate: 5.5, depth: 10, delay: 0.2 }, dest: shaper });
    }
    s.tone({ wave: 'sawtooth', freq: 82.41 * pitch, when, duration: 0.42, volume: 0.22, env, dest: shaper });
    s.noise({ when, duration: 0.04, volume: 0.35, filter: { type: 'highpass', freq: 2500 }, dest: shaper });
    if (last) last.onended = () => { try { shaper.disconnect(); out.disconnect(); } catch (_) { /* noop */ } };
    return 0.6;
  },

  /** Hair back (whoosh): band-passed noise sweeping up over 250 ms. */
  hair_back(s, { when, volume, pitch, dest }) {
    s.noise({ when, duration: 0.25, volume: 0.4 * volume, filter: { type: 'bandpass', freq: 400 * pitch, freqTo: 2500 * pitch, sweep: 0.22, Q: 1 }, env: E(0.08, 0.17, 0, 0.03), dest });
    return 0.35;
  },

  /** Rubble: eight low thuds at uneven spacing, fading, with pebble clicks. */
  rubble(s, { when, volume, pitch, dest }) {
    const times = [0, 0.09, 0.21, 0.27, 0.4, 0.55, 0.63, 0.82];
    times.forEach((t, i) => {
      const v = (1 - i * 0.09) * volume;
      s.noise({ when: when + t, duration: 0.05, volume: 0.35 * v, filter: { type: 'lowpass', freq: 600 }, dest });
      s.tone({ wave: 'triangle', freq: (55 + (i % 3) * 12) * pitch, slideFrom: 140 * pitch, slideTime: 0.03, when: when + t, duration: 0.05, volume: 0.4 * v, env: E(0.001, 0.04, 0.2, 0.03), dest });
      s.noise({ mode: 'short', playbackRate: 1.2 + (i % 4) * 0.4, when: when + t + 0.02, duration: 0.01, volume: 0.12 * v, filter: { type: 'bandpass', freq: 3000, Q: 1.5 }, dest });
    });
    return 1.0;
  },

  /** Chair (someone sits / scrapes): 60 ms of low noise with a wooden knock. */
  chair(s, { when, volume, pitch, dest }) {
    s.noise({ when, duration: 0.06, volume: 0.3 * volume, filter: { type: 'lowpass', freq: 700, freqTo: 250, sweep: 0.06 }, dest });
    s.tone({ wave: 'triangle', freq: 110 * pitch, slideFrom: 160 * pitch, slideTime: 0.02, when, duration: 0.04, volume: 0.3 * volume, env: E(0.001, 0.03, 0.2, 0.02), dest });
    return 0.12;
  },

  /** Jukebox 1–4: four two-second pulse jingles (the house-system song previews at Palmer's), each with a triangle root. */
  jukebox_1(s, o) { return jukebox(s, o, [523.25, 659.25, 783.99, 659.25, 523.25, 587.33, 659.25, 523.25], 261.63); }, // C major, bouncy
  jukebox_2(s, o) { return jukebox(s, o, [440, 523.25, 659.25, 587.33, 523.25, 440, 392, 440], 220); },               // A minor, mournful
  jukebox_3(s, o) { return jukebox(s, o, [587.33, 587.33, 739.99, 880, 739.99, 587.33, 659.25, 587.33], 293.66); },   // D major, boogie
  jukebox_4(s, o) { return jukebox(s, o, [392, 493.88, 587.33, 783.99, 587.33, 493.88, 392, 493.88], 196); },         // G major, waltz-ish
};

/** Shared body of the jukebox jingles: eight 8th notes at 240 BPM (2 s) on a 25 % pulse over a triangle root. */
function jukebox(s, { when, volume, pitch, dest }, notes, root) {
  notes.forEach((f, i) => {
    s.tone({ wave: 'pulse', duty: 0.25, freq: f * pitch, when: when + i * 0.25, duration: 0.2, volume: 0.26 * volume, env: E(0.003, 0.05, 0.7, 0.04), vibrato: { rate: 6, depth: 10, delay: 0.08 }, dest });
  });
  s.tone({ wave: 'triangle', freq: root * pitch, when, duration: 0.95, volume: 0.3 * volume, env: E(0.005, 0.05, 0.85, 0.05), dest });
  s.tone({ wave: 'triangle', freq: root * 1.5 * pitch, when: when + 1.0, duration: 0.95, volume: 0.3 * volume, env: E(0.005, 0.05, 0.85, 0.05), dest });
  return 2.1;
}

/** DESIGN.md calls the THUD word `thud_low`; it is the same recipe as `thud_word`. */
SFX.thud_low = SFX.thud_word;

/**
 * Wind (the alley's and the rubble's map `ambient`): 1.2 s of band-passed noise sweeping up with a slow
 * swell. ExploreScene re-fires it 300 ms before the reported end, so consecutive gusts overlap into a loop.
 */
SFX.wind = function wind(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 1.2, volume: 0.18 * volume, filter: { type: 'bandpass', freq: 500 * pitch, freqTo: 900 * pitch, sweep: 1.2, Q: 0.7 }, env: E(0.4, 0.3, 0.6, 0.4), dest });
  return 1.6; // gate 1.2 s + 0.4 s release
};

/** Rail chime (the Blue Line's doors): the two-tone light-rail chime, E5 then C5, sine with a soft pulse under it. */
SFX.rail_chime = function rail_chime(s, { when, volume, pitch, dest }) {
  for (const [i, f] of [[0, 659.25], [1, 523.25]]) {
    s.tone({ wave: 'sine', freq: f * pitch, when: when + i * 0.32, duration: 0.3, volume: 0.32 * volume, env: E(0.005, 0.25, 0.3, 0.05), dest });
    s.tone({ wave: 'pulse', duty: 0.125, freq: f * pitch, when: when + i * 0.32, duration: 0.2, volume: 0.05 * volume, env: E(0.005, 0.15, 0.2, 0.05), dest });
  }
  return 0.7;
};

/** PA ding (before a light-rail announcement): one bright tone, G5, with a short decay. */
SFX.pa_ding = function pa_ding(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'sine', freq: 783.99 * pitch, when, duration: 0.45, volume: 0.3 * volume, env: E(0.003, 0.4, 0.2, 0.05), dest });
  s.tone({ wave: 'triangle', freq: 1567.98 * pitch, when, duration: 0.15, volume: 0.08 * volume, env: E(0.003, 0.12, 0, 0.02), dest });
  return 0.5;
};

/**
 * Rail clack (the train's map `ambient`): wheels over joints, "da-dum" twice in 1 s, over a low rumble.
 * ExploreScene re-fires it 300 ms before the reported end, so it loops.
 */
SFX.rail_clack = function rail_clack(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 1.3, volume: 0.05 * volume, filter: { type: 'lowpass', freq: 220 * pitch }, env: E(0.1, 0.2, 0.8, 0.2), dest });
  for (const t of [0, 0.12, 0.5, 0.62]) {
    s.noise({ when: when + t, duration: 0.05, volume: 0.16 * volume, filter: { type: 'bandpass', freq: 900 * pitch, Q: 1.2 }, env: E(0.002, 0.04, 0, 0.01), dest });
  }
  return 1.5; // gate 1.3 s + 0.2 s release
};

// ---------------------------------------------------------------------------
// Chapter 2, the Potato Belt (docs/chapters/CH02_DESIGN.md "Audio"). Every recipe
// starts at `when` and is silent by the duration it returns.
// ---------------------------------------------------------------------------

/** Thruster (the van lifts): an igniter spark, then a welded-on rocket catching and holding for a second. */
SFX.thruster = function thruster(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.03, volume: 0.45 * volume, filter: { type: 'highpass', freq: 2500 }, dest });
  s.tone({ wave: 'sawtooth', freq: 70 * pitch, slideFrom: 28 * pitch, slideTime: 0.22, when, duration: 0.95, volume: 0.3 * volume, env: E(0.05, 0.15, 0.8, 0.12), vibrato: { rate: 31, depth: 55 }, dest });
  s.noise({ when: when + 0.02, duration: 0.95, volume: 0.42 * volume, filter: { type: 'bandpass', freq: 250 * pitch, freqTo: 1100 * pitch, sweep: 0.3, Q: 0.6 }, env: E(0.18, 0.2, 0.75, 0.12), dest });
  s.noise({ mode: 'short', playbackRate: 0.35 * pitch, rateTo: 0.8 * pitch, rateTime: 0.3, when: when + 0.02, duration: 0.9, volume: 0.07 * volume, filter: { type: 'lowpass', freq: 1800 }, env: E(0.15, 0.2, 0.7, 0.1), dest });
  return 1.15;
};

/** Door, soft: a timid knock. Two knuckle taps, the second quieter; higher and far lighter than `door`. */
SFX.door_soft = function door_soft(s, { when, volume, pitch, dest }) {
  for (const [t, v] of [[0, 1], [0.14, 0.75]]) {
    s.tone({ wave: 'triangle', freq: 250 * pitch, slideFrom: 340 * pitch, slideTime: 0.025, when: when + t, duration: 0.035, volume: 0.32 * v * volume, env: E(0.001, 0.03, 0.15, 0.03), dest });
    s.noise({ when: when + t, duration: 0.02, volume: 0.14 * v * volume, filter: { type: 'bandpass', freq: 1500 * pitch, Q: 1 }, dest });
  }
  return 0.25;
};

/** Toll chime: a bureaucratic two-note chime, C5 then F5. Equal lengths, flat tops, no warmth. */
SFX.toll_chime = function toll_chime(s, { when, volume, pitch, dest }) {
  for (const [i, f] of [[0, 523.25], [1, 698.46]]) {
    s.tone({ wave: 'pulse', duty: 0.25, freq: f * pitch, when: when + i * 0.2, duration: 0.17, volume: 0.2 * volume, env: E(0.002, 0.03, 0.85, 0.02), dest });
    s.tone({ wave: 'triangle', freq: f * 2 * pitch, when: when + i * 0.2, duration: 0.17, volume: 0.14 * volume, env: E(0.002, 0.12, 0.3, 0.03), dest });
  }
  return 0.45;
};

/** Bonk (the van bumps a hull): a dull thump, then a huge hollow tank ringing on four partials that do not agree. */
SFX.bonk_hull = function bonk_hull(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'triangle', freq: 55 * pitch, slideFrom: 150 * pitch, slideTime: 0.04, when, duration: 0.12, volume: 0.55 * volume, env: E(0.001, 0.1, 0.2, 0.05), dest });
  s.noise({ when, duration: 0.03, volume: 0.3 * volume, filter: { type: 'lowpass', freq: 1500 }, dest });
  for (const [f, v, d] of [[98, 0.28, 0.6], [163, 0.18, 0.5], [262, 0.11, 0.38], [417, 0.06, 0.25]]) {
    s.tone({ wave: 'sine', freq: f * pitch, when, duration: d, volume: v * volume, env: E(0.002, d, 0, 0.04), dest });
  }
  s.noise({ mode: 'short', playbackRate: 0.45 * pitch, when, duration: 0.18, volume: 0.1 * volume, filter: { type: 'bandpass', freq: 900, Q: 2 }, dest });
  return 0.75;
};

/** Validate (the parking ticket): the stamp's arm, the stamp, and one approving beep on A6. */
SFX.validate = function validate(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.025, volume: 0.4 * volume, filter: { type: 'bandpass', freq: 2200, Q: 0.8 }, dest });
  s.tone({ wave: 'triangle', freq: 80 * pitch, slideFrom: 190 * pitch, slideTime: 0.03, when: when + 0.045, duration: 0.06, volume: 0.6 * volume, env: E(0.001, 0.05, 0.2, 0.03), dest });
  s.noise({ when: when + 0.045, duration: 0.05, volume: 0.4 * volume, filter: { type: 'lowpass', freq: 1400 }, dest });
  s.tone({ wave: 'pulse', duty: 0.5, freq: 1760 * pitch, when: when + 0.2, duration: 0.11, volume: 0.22 * volume, env: E(0.002, 0.02, 0.9, 0.02), dest });
  return 0.38;
};

/** Squelch, big (the van lands in deep mud): `squelch` an octave down and three times as long, with three slow bubbles after. */
SFX.squelch_big = function squelch_big(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'triangle', freq: 42 * pitch, slideFrom: 130 * pitch, slideTime: 0.07, when, duration: 0.22, volume: 0.6 * volume, env: E(0.001, 0.18, 0.25, 0.06), dest });
  s.tone({ wave: 'pulse', duty: 0.5, freq: 60 * pitch, slideFrom: 520 * pitch, slideTime: 0.4, when: when + 0.02, duration: 0.42, volume: 0.36 * volume, env: E(0.01, 0.25, 0.5, 0.08), vibrato: { rate: 24, depth: 80 }, dest });
  s.noise({ when, duration: 0.45, volume: 0.3 * volume, filter: { type: 'lowpass', freq: 900 * pitch, freqTo: 180 * pitch, sweep: 0.45 }, dest });
  for (let i = 0; i < 3; i++) {
    s.tone({ wave: 'sine', freq: (150 - i * 22) * pitch, slideFrom: (70 - i * 8) * pitch, slideTime: 0.05, when: when + 0.42 + i * 0.1, duration: 0.05, volume: 0.28 * volume, env: E(0.004, 0.04, 0.3, 0.03), dest });
  }
  return 0.78;
};

/** Fuzz click (the pedal goes on): a footswitch click, then a quarter second of A2 + E3 through the wave shaper. */
SFX.fuzz_click = function fuzz_click(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'pulse', duty: 0.25, freq: 2400 * pitch, when, duration: 0.006, volume: 0.3 * volume, env: E(0.001, 0.005, 0.3, 0.01), dest });
  s.noise({ when, duration: 0.012, volume: 0.35 * volume, filter: { type: 'bandpass', freq: 3000, Q: 1 }, dest });
  s.tone({ wave: 'triangle', freq: 90 * pitch, slideFrom: 160 * pitch, slideTime: 0.02, when, duration: 0.025, volume: 0.35 * volume, env: E(0.001, 0.02, 0.2, 0.02), dest });
  const ctx = s.ctx;
  const out = ctx.createGain();
  out.gain.value = 0.42 * volume;
  out.connect(dest || s.dest);
  const shaper = makeDistortion(ctx, 90, out);
  const t = when + 0.07;
  const env = E(0.002, 0.12, 0.5, 0.06);
  let last = null;
  for (const [f, det] of [[110, -9], [164.81, 9]]) { // A2 E3
    last = s.tone({ wave: 'sawtooth', freq: f * pitch, when: t, duration: 0.24, volume: 0.3, env, detune: det, dest: shaper });
  }
  s.noise({ when: t, duration: 0.24, volume: 0.06, filter: { type: 'highpass', freq: 3000 }, env, dest: shaper });
  if (last) last.onended = () => { try { shaper.disconnect(); out.disconnect(); } catch (_) { /* noop */ } };
  return 0.42;
};

/** Lock on (a Riot Drone picks someone): a targeting whine rising two octaves, then two blips on E7. */
SFX.lock_on = function lock_on(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'pulse', duty: 0.125, freq: 2093 * pitch, slideFrom: 520 * pitch, slideTime: 0.42, when, duration: 0.44, volume: 0.2 * volume, env: E(0.03, 0.1, 0.85, 0.03), vibrato: { rate: 14, depth: 30 }, dest });
  s.tone({ wave: 'sawtooth', freq: 1046.5 * pitch, slideFrom: 260 * pitch, slideTime: 0.42, when, duration: 0.44, volume: 0.08 * volume, env: E(0.03, 0.1, 0.85, 0.03), dest });
  for (let i = 0; i < 2; i++) {
    s.tone({ wave: 'pulse', duty: 0.5, freq: 2637 * pitch, when: when + 0.5 + i * 0.09, duration: 0.045, volume: 0.28 * volume, env: E(0.001, 0.02, 0.8, 0.015), dest });
  }
  return 0.72;
};

/** ZAP (the stun blast): a snap, two voices falling four octaves with a 55 Hz shake, and a metallic crackle after them. */
SFX.zap = function zap(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.02, volume: 0.5 * volume, filter: { type: 'highpass', freq: 3000 }, dest });
  s.tone({ wave: 'sawtooth', freq: 180 * pitch, slideFrom: 3200 * pitch, slideTime: 0.2, when, duration: 0.22, volume: 0.32 * volume, env: E(0.001, 0.12, 0.5, 0.04), vibrato: { rate: 55, depth: 220 }, dest });
  s.tone({ wave: 'pulse', duty: 0.125, freq: 270 * pitch, slideFrom: 4800 * pitch, slideTime: 0.2, when: when + 0.01, duration: 0.21, volume: 0.2 * volume, env: E(0.001, 0.12, 0.5, 0.04), vibrato: { rate: 55, depth: 220 }, dest });
  s.noise({ mode: 'short', playbackRate: 3 * pitch, rateTo: 0.7 * pitch, rateTime: 0.3, when, duration: 0.32, volume: 0.22 * volume, filter: { type: 'bandpass', freq: 3500, freqTo: 900, sweep: 0.3, Q: 1.2 }, dest });
  return 0.42;
};

/** Roof boom (EXECUTE BREACH): the roof detonates inward. A crack, a 34 Hz boom under a falling roar, then nine pieces of roof landing. */
SFX.roof_boom = function roof_boom(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.03, volume: 0.45 * volume, filter: { type: 'highpass', freq: 1500 }, dest });
  s.tone({ wave: 'sine', freq: 34 * pitch, slideFrom: 120 * pitch, slideTime: 0.12, when, duration: 0.6, volume: 0.75 * volume, env: E(0.002, 0.45, 0.25, 0.2), dest });
  s.tone({ wave: 'triangle', freq: 68 * pitch, slideFrom: 240 * pitch, slideTime: 0.1, when, duration: 0.35, volume: 0.3 * volume, env: E(0.002, 0.3, 0.2, 0.1), dest });
  s.noise({ when, duration: 0.7, volume: 0.35 * volume, filter: { type: 'lowpass', freq: 2400, freqTo: 300, sweep: 0.6 }, env: E(0.005, 0.7, 0, 0.05), dest });
  const debris = [0.22, 0.31, 0.37, 0.48, 0.56, 0.69, 0.78, 0.93, 1.02];
  debris.forEach((t, i) => {
    const v = (1 - i * 0.08) * volume;
    s.noise({ mode: 'short', playbackRate: 0.9 + (i % 4) * 0.35, when: when + t, duration: 0.03, volume: 0.2 * v, filter: { type: 'bandpass', freq: 2200 + (i % 3) * 700, Q: 1.5 }, dest });
    s.tone({ wave: 'triangle', freq: (90 + (i % 3) * 25) * pitch, slideFrom: 200 * pitch, slideTime: 0.02, when: when + t, duration: 0.035, volume: 0.22 * v, env: E(0.001, 0.03, 0.2, 0.02), dest });
  });
  return 1.25;
};

/** Rifle clatter: a rifle dropped on concrete. The stock lands under six metal hits, each sooner and quieter. */
SFX.rifle_clatter = function rifle_clatter(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'triangle', freq: 120 * pitch, slideFrom: 220 * pitch, slideTime: 0.03, when, duration: 0.05, volume: 0.4 * volume, env: E(0.001, 0.04, 0.2, 0.03), dest });
  const hits = [0, 0.14, 0.24, 0.31, 0.36, 0.395];
  hits.forEach((t, i) => {
    const v = (1 - i * 0.14) * volume;
    s.noise({ mode: 'short', playbackRate: (1.1 + (i % 3) * 0.45) * pitch, when: when + t, duration: 0.035, volume: 0.3 * v, filter: { type: 'bandpass', freq: 2600 + (i % 2) * 1200, Q: 2 }, dest });
    s.tone({ wave: 'triangle', freq: (i % 2 ? 1250 : 880) * pitch, when: when + t, duration: 0.02, volume: 0.22 * v, env: E(0.001, 0.015, 0.2, 0.02), dest });
    s.noise({ when: when + t, duration: 0.012, volume: 0.3 * v, filter: { type: 'highpass', freq: 2500 }, dest });
  });
  return 0.5;
};

/** Clipboard slap: a wet slap (a bright smack over a falling, wobbling pulse), then the clipboard skittering away in three clicks. */
SFX.clipboard_slap = function clipboard_slap(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.06, volume: 0.6 * volume, filter: { type: 'bandpass', freq: 3200 * pitch, freqTo: 800 * pitch, sweep: 0.05, Q: 0.8 }, dest });
  s.tone({ wave: 'pulse', duty: 0.5, freq: 160 * pitch, slideFrom: 700 * pitch, slideTime: 0.06, when, duration: 0.07, volume: 0.3 * volume, env: E(0.002, 0.05, 0.4, 0.03), vibrato: { rate: 30, depth: 60 }, dest });
  [0.17, 0.25, 0.3].forEach((t, i) => {
    const v = (1 - i * 0.25) * volume;
    s.noise({ when: when + t, duration: 0.015, volume: 0.3 * v, filter: { type: 'bandpass', freq: 1800, Q: 1.2 }, dest });
    s.tone({ wave: 'triangle', freq: (520 + i * 90) * pitch, when: when + t, duration: 0.018, volume: 0.25 * v, env: E(0.001, 0.014, 0.2, 0.02), dest });
  });
  return 0.42;
};

/** Phone buzz (FINAL NOTICE): two 320 ms vibrations on a hard surface, a 165 Hz motor with the table rattling along. */
SFX.phone_buzz = function phone_buzz(s, { when, volume, pitch, dest }) {
  const env = E(0.01, 0.03, 0.9, 0.03);
  for (let i = 0; i < 2; i++) {
    const t = when + i * 0.5;
    s.tone({ wave: 'pulse', duty: 0.25, freq: 165 * pitch, when: t, duration: 0.32, volume: 0.22 * volume, env, vibrato: { rate: 38, depth: 35 }, dest });
    s.tone({ wave: 'sawtooth', freq: 82.5 * pitch, when: t, duration: 0.32, volume: 0.14 * volume, env, dest });
    s.noise({ mode: 'short', playbackRate: 0.35 * pitch, when: t, duration: 0.32, volume: 0.06 * volume, filter: { type: 'bandpass', freq: 1600, Q: 1.5 }, env, dest });
  }
  return 0.95;
};

/** Crash, big: a big crash cymbal. The stick, a wide wash, and two metallic layers under a 1.7 s tail (`cymbal` is 0.65 s). */
SFX.crash_big = function crash_big(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'triangle', freq: 300 * pitch, slideFrom: 520 * pitch, slideTime: 0.02, when, duration: 0.03, volume: 0.25 * volume, env: E(0.001, 0.025, 0.2, 0.02), dest });
  s.noise({ when, duration: 1.7, volume: 0.42 * volume, filter: { type: 'highpass', freq: 4200 }, dest });
  s.noise({ when, duration: 0.5, volume: 0.3 * volume, filter: { type: 'bandpass', freq: 2600, Q: 0.6 }, dest });
  s.noise({ mode: 'short', playbackRate: 1.9 * pitch, when, duration: 0.9, volume: 0.12 * volume, filter: { type: 'bandpass', freq: 6500, Q: 1.2 }, dest });
  s.noise({ mode: 'short', playbackRate: 2.7 * pitch, when, duration: 1.3, volume: 0.07 * volume, filter: { type: 'bandpass', freq: 9000, Q: 1.5 }, dest });
  return 1.85;
};

// ---- Chapter 3: the Library (docs/chapters/CH03_DESIGN.md "Audio") -------------------------------------------

/** The Shush: one long breath through the teeth. A band of hiss that swells for most of a second and is cut off. */
SFX.shush = function shush(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.9, volume: 0.5 * volume, filter: { type: 'bandpass', freq: 4200 * pitch, freqTo: 5200 * pitch, sweep: 0.9, Q: 0.7 }, env: E(0.06, 0.2, 0.85, 0.05), dest });
  s.noise({ when, duration: 0.9, volume: 0.25 * volume, filter: { type: 'highpass', freq: 7000 }, env: E(0.1, 0.2, 0.8, 0.04), dest });
  return 1.0;
};

/** A letter lights on the room's word: a small glassy tick, and a fifth over it. */
SFX.letter_on = function letter_on(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'triangle', freq: 1568 * pitch, when, duration: 0.02, volume: 0.3 * volume, env: E(0.001, 0.015, 0.4, 0.02), dest });
  s.tone({ wave: 'pulse', duty: 0.125, freq: 2349 * pitch, when: when + 0.02, duration: 0.02, volume: 0.16 * volume, env: E(0.001, 0.015, 0.3, 0.025), dest });
  return 0.08;
};

/** One bad wheel (the Squeaky Cart), or a board at half the pitch: a thin pulse bent up and back down. */
SFX.squeak = function squeak(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'pulse', duty: 0.125, freq: 2300 * pitch, slideFrom: 1500 * pitch, slideTime: 0.07, when, duration: 0.09, volume: 0.2 * volume, env: E(0.004, 0.05, 0.6, 0.03), vibrato: { rate: 45, depth: 90 }, dest });
  s.tone({ wave: 'pulse', duty: 0.125, freq: 1900 * pitch, slideFrom: 2500 * pitch, slideTime: 0.06, when: when + 0.11, duration: 0.07, volume: 0.15 * volume, env: E(0.004, 0.04, 0.5, 0.03), vibrato: { rate: 45, depth: 90 }, dest });
  return 0.24;
};

/** The deadline's last two minutes: a dry clock tick, once a second. */
SFX.tick = function tick(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.008, volume: 0.4 * volume, filter: { type: 'bandpass', freq: 4500 * pitch, Q: 2 }, dest });
  s.tone({ wave: 'triangle', freq: 2100 * pitch, when, duration: 0.008, volume: 0.22 * volume, env: E(0.001, 0.006, 0.3, 0.012), dest });
  return 0.04;
};

/** The Librarian's date stamp: the ratchet, then the thunk on the desk. */
SFX.stamp = function stamp(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.012, volume: 0.3 * volume, filter: { type: 'bandpass', freq: 3000 * pitch, Q: 1.5 }, dest });
  const t = when + 0.05;
  s.noise({ when: t, duration: 0.06, volume: 0.6 * volume, filter: { type: 'lowpass', freq: 1200 }, dest });
  s.tone({ wave: 'triangle', freq: 80 * pitch, slideFrom: 190 * pitch, slideTime: 0.05, when: t, duration: 0.09, volume: 0.65 * volume, env: E(0.001, 0.07, 0.2, 0.04), dest });
  return 0.2;
};

/** The potatoes speak: two soft breaths of air through a narrow band, barely there. */
SFX.whisper = function whisper(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.09, volume: 0.14 * volume, filter: { type: 'bandpass', freq: 2400 * pitch, freqTo: 3200 * pitch, sweep: 0.09, Q: 1.8 }, env: E(0.02, 0.05, 0.3, 0.03), dest });
  s.noise({ when: when + 0.11, duration: 0.12, volume: 0.1 * volume, filter: { type: 'bandpass', freq: 3000 * pitch, freqTo: 1900 * pitch, sweep: 0.12, Q: 1.8 }, env: E(0.03, 0.07, 0.2, 0.03), dest });
  return 0.28;
};

/** A page turns: paper dragged across paper, and the flick at the end. */
SFX.page_turn = function page_turn(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.14, volume: 0.22 * volume, filter: { type: 'bandpass', freq: 1800 * pitch, freqTo: 5200 * pitch, sweep: 0.14, Q: 0.9 }, env: E(0.03, 0.09, 0.3, 0.02), dest });
  s.noise({ when: when + 0.15, duration: 0.02, volume: 0.3 * volume, filter: { type: 'highpass', freq: 4000 }, dest });
  return 0.22;
};

/** Under the tarp: thirteen uneven ticks (the drum machine's 13/8, 3+3+3+2+2), a gap, thirteen more. */
SFX.tick_138 = function tick_138(s, { when, volume, pitch, dest }) {
  const groups = [3, 3, 3, 2, 2];
  let t = when;
  for (let bar = 0; bar < 2; bar++) {
    for (const g of groups) {
      for (let i = 0; i < g; i++) {
        const accent = i === 0 ? 1 : 0.55;
        s.noise({ when: t, duration: 0.008, volume: 0.3 * accent * volume, filter: { type: 'bandpass', freq: (accent === 1 ? 3800 : 5200) * pitch, Q: 2 }, dest });
        s.tone({ wave: 'triangle', freq: (accent === 1 ? 1500 : 2100) * pitch, when: t, duration: 0.008, volume: 0.18 * accent * volume, env: E(0.001, 0.006, 0.3, 0.012), dest });
        t += 0.1;
      }
    }
    if (bar === 0) t += 0.3;
  }
  return t - when;
};

/** A folding table: the legs swing out with a scrape, two latches, and the top lands. */
SFX.table_clack = function table_clack(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.18, volume: 0.2 * volume, filter: { type: 'bandpass', freq: 1400 * pitch, freqTo: 900 * pitch, sweep: 0.18, Q: 1.2 }, dest });
  [0.2, 0.28].forEach((dt) => {
    s.noise({ when: when + dt, duration: 0.015, volume: 0.4 * volume, filter: { type: 'bandpass', freq: 2600 * pitch, Q: 2 }, dest });
    s.tone({ wave: 'triangle', freq: 980 * pitch, when: when + dt, duration: 0.02, volume: 0.25 * volume, env: E(0.001, 0.015, 0.2, 0.02), dest });
  });
  s.noise({ when: when + 0.4, duration: 0.07, volume: 0.5 * volume, filter: { type: 'lowpass', freq: 900 }, dest });
  s.tone({ wave: 'triangle', freq: 110 * pitch, slideFrom: 170 * pitch, slideTime: 0.05, when: when + 0.4, duration: 0.09, volume: 0.45 * volume, env: E(0.001, 0.07, 0.2, 0.04), dest });
  return 0.55;
};

/** A tall stool dragged into place: wood on tile, a low judder. */
SFX.stool_scrape = function stool_scrape(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.42, volume: 0.28 * volume, filter: { type: 'bandpass', freq: 700 * pitch, Q: 1.4 }, env: E(0.02, 0.2, 0.7, 0.06), dest });
  s.tone({ wave: 'sawtooth', freq: 62 * pitch, when, duration: 0.42, volume: 0.12 * volume, env: E(0.02, 0.2, 0.6, 0.06), vibrato: { rate: 22, depth: 12 }, dest });
  return 0.5;
};

/** A rusted cash box set down: a tin clank, and the lid rattling once. */
SFX.tin_clank = function tin_clank(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.03, volume: 0.4 * volume, filter: { type: 'bandpass', freq: 3400 * pitch, Q: 3 }, dest });
  s.tone({ wave: 'square', freq: 740 * pitch, when, duration: 0.12, volume: 0.12 * volume, env: E(0.001, 0.1, 0.1, 0.06), dest });
  s.tone({ wave: 'triangle', freq: 1110 * pitch, when, duration: 0.16, volume: 0.14 * volume, env: E(0.001, 0.12, 0.1, 0.08), dest });
  s.noise({ when: when + 0.14, duration: 0.02, volume: 0.22 * volume, filter: { type: 'bandpass', freq: 3000 * pitch, Q: 3 }, dest });
  return 0.32;
};

/** A signature without looking: three quick strokes of a pen and the flick off the end. */
SFX.scribble = function scribble(s, { when, volume, pitch, dest }) {
  [0, 0.09, 0.2].forEach((dt, i) => {
    s.noise({ when: when + dt, duration: 0.07 + i * 0.02, volume: 0.18 * volume, filter: { type: 'bandpass', freq: (3600 - i * 500) * pitch, freqTo: (4400 - i * 300) * pitch, sweep: 0.07, Q: 1.6 }, env: E(0.005, 0.04, 0.5, 0.02), dest });
  });
  s.noise({ when: when + 0.34, duration: 0.03, volume: 0.22 * volume, filter: { type: 'highpass', freq: 5000 }, dest });
  return 0.4;
};

/** A book slides home into a gap one book wide: paper on wood, then a soft stop. */
SFX.book_slide = function book_slide(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.24, volume: 0.22 * volume, filter: { type: 'bandpass', freq: 1200 * pitch, freqTo: 2200 * pitch, sweep: 0.24, Q: 1 }, env: E(0.02, 0.1, 0.6, 0.04), dest });
  s.noise({ when: when + 0.25, duration: 0.04, volume: 0.35 * volume, filter: { type: 'lowpass', freq: 700 }, dest });
  s.tone({ wave: 'triangle', freq: 140 * pitch, when: when + 0.25, duration: 0.05, volume: 0.25 * volume, env: E(0.001, 0.04, 0.2, 0.03), dest });
  return 0.34;
};

// ---- Chapter 3: the mansion --------------------------------------------------------------------------------------

/** The van docks: a hull bump, the clamps biting one after the other, and the seal hissing shut. */
SFX.dock_clunk = function dock_clunk(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.1, volume: 0.55 * volume, filter: { type: 'lowpass', freq: 600 }, dest });
  s.tone({ wave: 'triangle', freq: 55 * pitch, slideFrom: 110 * pitch, slideTime: 0.1, when, duration: 0.16, volume: 0.6 * volume, env: E(0.001, 0.12, 0.2, 0.05), dest });
  [0.22, 0.32].forEach((dt) => {
    s.noise({ when: when + dt, duration: 0.03, volume: 0.4 * volume, filter: { type: 'bandpass', freq: 1800 * pitch, Q: 2.5 }, dest });
    s.tone({ wave: 'square', freq: 330 * pitch, when: when + dt, duration: 0.05, volume: 0.1 * volume, env: E(0.001, 0.04, 0.1, 0.03), dest });
  });
  s.noise({ when: when + 0.42, duration: 0.4, volume: 0.18 * volume, filter: { type: 'highpass', freq: 5000 }, env: E(0.01, 0.2, 0.5, 0.15), dest });
  return 0.85;
};

/** SCHLUCK: a hand meets the residue. A wet low suck that bends down and does not let go, and a small tacky pop. */
SFX.schluck = function schluck(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.22, volume: 0.45 * volume, filter: { type: 'bandpass', freq: 900 * pitch, freqTo: 300 * pitch, sweep: 0.2, Q: 3 }, env: E(0.01, 0.15, 0.4, 0.05), dest });
  s.tone({ wave: 'sine', freq: 70 * pitch, slideFrom: 190 * pitch, slideTime: 0.18, when, duration: 0.24, volume: 0.5 * volume, env: E(0.005, 0.18, 0.3, 0.05), vibrato: { rate: 24, depth: 14 }, dest });
  s.tone({ wave: 'pulse', duty: 0.25, freq: 240 * pitch, slideFrom: 120 * pitch, slideTime: 0.03, when: when + 0.26, duration: 0.04, volume: 0.16 * volume, env: E(0.001, 0.03, 0.2, 0.02), dest });
  return 0.34;
};

/** Golf clap: eight small, dry, polite claps, thinning out. Nobody is moved. */
SFX.golf_clap = function golf_clap(s, { when, volume, pitch, dest }) {
  const at = [0, 0.11, 0.2, 0.33, 0.41, 0.56, 0.71, 0.95];
  at.forEach((dt, i) => {
    const v = (1 - i * 0.09) * volume;
    s.noise({ when: when + dt, duration: 0.02, volume: 0.28 * v, filter: { type: 'bandpass', freq: (1500 + (i % 3) * 300) * pitch, Q: 1.4 }, dest });
  });
  return 1.0;
};

/** A word nobody is allowed to hear: the censor's tone, flat, one kilohertz. */
SFX.bleep = function bleep(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'sine', freq: 1000 * pitch, when, duration: 0.42, volume: 0.3 * volume, env: E(0.004, 0.38, 1, 0.02), dest });
  return 0.44;
};

/** A camera nobody is holding: the shutter opens, and closes. */
SFX.shutter = function shutter(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.014, volume: 0.45 * volume, filter: { type: 'bandpass', freq: 4200 * pitch, Q: 2.4 }, dest });
  s.tone({ wave: 'square', freq: 1800 * pitch, when, duration: 0.01, volume: 0.08 * volume, env: E(0.001, 0.008, 0.1, 0.004), dest });
  s.noise({ when: when + 0.09, duration: 0.03, volume: 0.36 * volume, filter: { type: 'bandpass', freq: 2400 * pitch, Q: 1.6 }, dest });
  s.noise({ when: when + 0.13, duration: 0.05, volume: 0.12 * volume, filter: { type: 'lowpass', freq: 900 }, dest });
  return 0.2;
};

/** The next slide: a projector's click and the shutter dropping. */
SFX.slide_click = function slide_click(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.012, volume: 0.4 * volume, filter: { type: 'bandpass', freq: 3200 * pitch, Q: 2 }, dest });
  s.noise({ when: when + 0.06, duration: 0.03, volume: 0.3 * volume, filter: { type: 'lowpass', freq: 1500 }, dest });
  s.tone({ wave: 'triangle', freq: 420 * pitch, when: when + 0.06, duration: 0.03, volume: 0.15 * volume, env: E(0.001, 0.02, 0.2, 0.02), dest });
  return 0.12;
};

/** A sliding door, fast: air pushed down a band from high to low, and the soft stop in its track. */
SFX.door_whoosh = function door_whoosh(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.3, volume: 0.5 * volume, filter: { type: 'bandpass', freq: 3800 * pitch, freqTo: 500 * pitch, sweep: 0.28, Q: 0.9 }, env: E(0.03, 0.2, 0.4, 0.06), dest });
  s.noise({ when: when + 0.3, duration: 0.04, volume: 0.3 * volume, filter: { type: 'lowpass', freq: 800 }, dest });
  return 0.4;
};

/** One bark, professional: short, low, finished. A dog who has done this before. */
SFX.bark_pro = function bark_pro(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'sawtooth', freq: 260 * pitch, slideFrom: 420 * pitch, slideTime: 0.06, when, duration: 0.13, volume: 0.35 * volume, env: E(0.004, 0.08, 0.3, 0.04), dest });
  s.tone({ wave: 'pulse', duty: 0.25, freq: 520 * pitch, slideFrom: 760 * pitch, slideTime: 0.05, when, duration: 0.1, volume: 0.14 * volume, env: E(0.004, 0.06, 0.2, 0.03), dest });
  s.noise({ when, duration: 0.1, volume: 0.22 * volume, filter: { type: 'bandpass', freq: 1300 * pitch, Q: 1.6 }, env: E(0.004, 0.07, 0.2, 0.03), dest });
  return 0.18;
};

/** A panel accepts: a bright two-note chirp (up a fifth), and a bolt drawn back. */
SFX.door_unlock = function door_unlock(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'pulse', duty: 0.25, freq: 1318.5 * pitch, when, duration: 0.05, volume: 0.2 * volume, env: E(0.001, 0.04, 0.5, 0.02), dest });
  s.tone({ wave: 'pulse', duty: 0.25, freq: 1975.5 * pitch, when: when + 0.06, duration: 0.07, volume: 0.2 * volume, env: E(0.001, 0.05, 0.5, 0.03), dest });
  s.noise({ when: when + 0.16, duration: 0.05, volume: 0.35 * volume, filter: { type: 'bandpass', freq: 1700 * pitch, Q: 2.5 }, dest });
  s.tone({ wave: 'triangle', freq: 180 * pitch, when: when + 0.16, duration: 0.06, volume: 0.3 * volume, env: E(0.001, 0.05, 0.2, 0.03), dest });
  return 0.26;
};

/** The silver cover comes off: a ring of polished metal, high and thin, that rings on after the lift. */
SFX.cloche = function cloche(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.02, volume: 0.25 * volume, filter: { type: 'highpass', freq: 4000 }, dest });
  [[2093, 0.2], [3136, 0.12], [4186, 0.08]].forEach(([f, v]) => {
    s.tone({ wave: 'sine', freq: f * pitch, when, duration: 1.0, volume: v * volume, env: E(0.002, 0.3, 0.3, 0.6), dest });
  });
  return 1.65; // the ring's release runs 0.6 s past its 1.0
};

/** The rotisserie's lasers: a held, slightly sour hum with a slow beat between its two voices. */
SFX.laser_hum = function laser_hum(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'sawtooth', freq: 233 * pitch, when, duration: 0.9, volume: 0.12 * volume, env: E(0.05, 0.2, 0.8, 0.15), dest });
  s.tone({ wave: 'sawtooth', freq: 236.5 * pitch, when, duration: 0.9, volume: 0.12 * volume, env: E(0.05, 0.2, 0.8, 0.15), dest });
  s.tone({ wave: 'sine', freq: 932 * pitch, when, duration: 0.9, volume: 0.05 * volume, env: E(0.05, 0.2, 0.8, 0.15), vibrato: { rate: 6, depth: 8 }, dest });
  return 1.0;
};

/** The pane hums a hit back: glass rated for four-four, ringing in a clean major third, unbothered. */
SFX.glass_hum = function glass_hum(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'sine', freq: 880 * pitch, when, duration: 0.6, volume: 0.16 * volume, env: E(0.01, 0.2, 0.5, 0.3), vibrato: { rate: 5, depth: 4 }, dest });
  s.tone({ wave: 'sine', freq: 1108.7 * pitch, when, duration: 0.6, volume: 0.1 * volume, env: E(0.01, 0.2, 0.5, 0.3), dest });
  return 0.95; // the release runs 0.3 s past the 0.6
};

/** A crack runs in the glass: a sharp tick and a short glassy split. */
SFX.crack_small = function crack_small(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.015, volume: 0.5 * volume, filter: { type: 'highpass', freq: 5000 }, dest });
  s.noise({ when: when + 0.01, duration: 0.12, volume: 0.25 * volume, filter: { type: 'bandpass', freq: 6000 * pitch, freqTo: 2500 * pitch, sweep: 0.12, Q: 3 }, dest });
  s.tone({ wave: 'triangle', freq: 2637 * pitch, when, duration: 0.08, volume: 0.12 * volume, env: E(0.001, 0.06, 0.1, 0.03), dest });
  return 0.16;
};

/** KRRR-CRACK: the dome goes. A tearing run of cracks that speeds up, a low split, and the glass letting go. */
SFX.crack_big = function crack_big(s, { when, volume, pitch, dest }) {
  let t = when;
  for (let i = 0; i < 9; i++) {
    s.noise({ when: t, duration: 0.02, volume: (0.3 + i * 0.03) * volume, filter: { type: 'bandpass', freq: (4800 - i * 250) * pitch, Q: 2.5 }, dest });
    t += 0.09 - i * 0.008;
  }
  s.noise({ when: t, duration: 0.5, volume: 0.6 * volume, filter: { type: 'lowpass', freq: 1400 }, env: E(0.002, 0.2, 0.3, 0.2), dest });
  s.tone({ wave: 'triangle', freq: 45 * pitch, slideFrom: 120 * pitch, slideTime: 0.2, when: t, duration: 0.45, volume: 0.7 * volume, env: E(0.002, 0.3, 0.2, 0.15), dest });
  s.noise({ when: t + 0.05, duration: 1.2, volume: 0.3 * volume, filter: { type: 'highpass', freq: 6000 }, env: E(0.01, 0.4, 0.3, 0.6), dest });
  return t - when + 1.9; // the last shimmer: 0.05 in, 1.2 long, 0.6 of release
};

/** A gasp: air back in the lungs. A quick in-breath, rising through a narrow band. */
SFX.gasp = function gasp(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.28, volume: 0.4 * volume, filter: { type: 'bandpass', freq: 900 * pitch, freqTo: 2400 * pitch, sweep: 0.25, Q: 1.3 }, env: E(0.02, 0.15, 0.6, 0.06), dest });
  s.noise({ when, duration: 0.28, volume: 0.12 * volume, filter: { type: 'highpass', freq: 4500 }, env: E(0.03, 0.15, 0.5, 0.05), dest });
  return 0.34;
};

// ----------------------------------------------------------------------------------------------- Chapter 4

/** A dog's bark off a wall: one short bark, and the same bark back, quieter and darker, a beat later. */
SFX.bark_wall = function bark_wall(s, { when, volume, pitch, dest }) {
  for (const [dt, v, f] of [[0, 1, 1], [0.14, 0.4, 0.8]]) {
    s.tone({ wave: 'sawtooth', freq: 300 * pitch * f, slideFrom: 470 * pitch * f, slideTime: 0.05, when: when + dt, duration: 0.11, volume: 0.34 * volume * v, env: E(0.003, 0.07, 0.3, 0.04), dest });
    s.noise({ when: when + dt, duration: 0.09, volume: 0.2 * volume * v, filter: { type: 'bandpass', freq: 1200 * pitch * f, Q: 1.5 }, env: E(0.003, 0.06, 0.2, 0.03), dest });
  }
  return 0.32;
};

/** A wire stripped: a short tug of filtered noise that rises, and a snip. */
SFX.wire_strip = function wire_strip(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.16, volume: 0.3 * volume, filter: { type: 'bandpass', freq: 900 * pitch, freqTo: 3200 * pitch, sweep: 0.16, Q: 3 }, env: E(0.01, 0.1, 0.6, 0.03), dest });
  s.tone({ wave: 'triangle', freq: 3600 * pitch, when: when + 0.17, duration: 0.02, volume: 0.25 * volume, env: E(0.001, 0.015, 0.2, 0.01), dest });
  return 0.24;
};

/** A laser tripwire arms: a thin rising sine and a high pulse settling onto one note. */
SFX.laser_arm = function laser_arm(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'sine', freq: 1760 * pitch, slideFrom: 440 * pitch, slideTime: 0.25, when, duration: 0.5, volume: 0.22 * volume, env: E(0.01, 0.1, 0.8, 0.1), dest });
  s.tone({ wave: 'pulse', duty: 0.125, freq: 3520 * pitch, when: when + 0.25, duration: 0.25, volume: 0.08 * volume, env: E(0.005, 0.1, 0.6, 0.08), vibrato: { rate: 30, depth: 15 }, dest });
  return 0.6;
};

/** KABOOM: a kick, a long low noise falling away, and a crash. */
SFX.kaboom = function kaboom(s, { when, volume, pitch, dest }) {
  s.drum('kick', { when, volume: 1.2 * volume, dest });
  s.tone({ wave: 'triangle', freq: 40 * pitch, slideFrom: 120 * pitch, slideTime: 0.3, when, duration: 0.6, volume: 0.6 * volume, env: E(0.001, 0.3, 0.4, 0.2), dest });
  s.noise({ when, duration: 1.2, volume: 0.6 * volume, filter: { type: 'lowpass', freq: 3000, freqTo: 200, sweep: 1.2 }, env: E(0.001, 0.5, 0.4, 0.5), dest });
  s.drum('crash', { when: when + 0.02, volume: 0.7 * volume, dest });
  return 1.55;
};

/** A cough: two short bursts of band-passed noise. */
SFX.cough = function cough(s, { when, volume, pitch, dest }) {
  for (const dt of [0, 0.16]) {
    s.noise({ when: when + dt, duration: 0.1, volume: 0.35 * volume, filter: { type: 'bandpass', freq: 700 * pitch, Q: 1.2 }, env: E(0.004, 0.06, 0.3, 0.03), dest });
    s.tone({ wave: 'triangle', freq: 180 * pitch, when: when + dt, duration: 0.06, volume: 0.15 * volume, env: E(0.004, 0.04, 0.2, 0.02), dest });
  }
  return 0.3;
};

/** A fist bump: a soft low knock. */
SFX.fist_bump = function fist_bump(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'triangle', freq: 110 * pitch, slideFrom: 180 * pitch, slideTime: 0.02, when, duration: 0.06, volume: 0.45 * volume, env: E(0.001, 0.04, 0.2, 0.02), dest });
  s.noise({ when, duration: 0.03, volume: 0.2 * volume, filter: { type: 'lowpass', freq: 900 }, dest });
  return 0.1;
};

/** An amp dragged across a floor: a long rough scrape with a wobble in it. */
SFX.amp_drag = function amp_drag(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.9, volume: 0.32 * volume, filter: { type: 'bandpass', freq: 400 * pitch, freqTo: 650 * pitch, sweep: 0.9, Q: 2 }, env: E(0.05, 0.2, 0.8, 0.2), dest });
  s.tone({ wave: 'sawtooth', freq: 70 * pitch, when, duration: 0.9, volume: 0.1 * volume, env: E(0.05, 0.2, 0.8, 0.2), vibrato: { rate: 14, depth: 60 }, dest });
  return 1.0;
};

/** A big breath in: noise opening up through a rising filter for a full second. */
SFX.breath_big = function breath_big(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 1.2, volume: 0.3 * volume, filter: { type: 'bandpass', freq: 500 * pitch, freqTo: 2400 * pitch, sweep: 1.2, Q: 0.8 }, env: E(0.4, 0.4, 0.8, 0.3), dest });
  return 1.45;
};

/** A syllable that misses: a quick falling vowel and air. */
SFX.syllable_whiff = function syllable_whiff(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'pulse', duty: 0.25, freq: 330 * pitch, slideFrom: 660 * pitch, slideTime: 0.12, when, duration: 0.14, volume: 0.18 * volume, env: E(0.005, 0.08, 0.3, 0.04), dest });
  s.noise({ when, duration: 0.18, volume: 0.18 * volume, filter: { type: 'highpass', freq: 2500, freqTo: 6000, sweep: 0.18 }, env: E(0.01, 0.1, 0.4, 0.05), dest });
  return 0.24;
};

/** The buzzer: the zap's sawtooth held flat and long, with a hard stop. */
SFX.buzzer = function buzzer(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'sawtooth', freq: 110 * pitch, when, duration: 0.9, volume: 0.3 * volume, env: E(0.002, 0.05, 0.9, 0.02), vibrato: { rate: 55, depth: 40 }, dest });
  s.tone({ wave: 'pulse', duty: 0.125, freq: 220 * pitch, when, duration: 0.9, volume: 0.16 * volume, env: E(0.002, 0.05, 0.9, 0.02), dest });
  s.noise({ when, duration: 0.9, volume: 0.1 * volume, filter: { type: 'bandpass', freq: 1800, Q: 1 }, env: E(0.002, 0.05, 0.9, 0.02), dest });
  return 0.95;
};

/** A fingernail on a crystal glass: one high ping that rings. */
SFX.glass_tap = function glass_tap(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'sine', freq: 2637 * pitch, when, duration: 0.6, volume: 0.22 * volume, env: E(0.001, 0.3, 0.3, 0.3), dest });
  s.tone({ wave: 'sine', freq: 3951 * pitch, when, duration: 0.3, volume: 0.08 * volume, env: E(0.001, 0.15, 0.2, 0.15), dest });
  s.noise({ when, duration: 0.01, volume: 0.15 * volume, filter: { type: 'highpass', freq: 5000 }, dest });
  return 0.7;
};

/** A case latch: two clicks, the second heavier. */
SFX.latch = function latch(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'triangle', freq: 1800 * pitch, when, duration: 0.012, volume: 0.25 * volume, env: E(0.001, 0.01, 0.2, 0.01), dest });
  s.tone({ wave: 'triangle', freq: 900 * pitch, slideFrom: 1400 * pitch, slideTime: 0.01, when: when + 0.07, duration: 0.03, volume: 0.35 * volume, env: E(0.001, 0.02, 0.2, 0.01), dest });
  s.noise({ when: when + 0.07, duration: 0.02, volume: 0.25 * volume, filter: { type: 'bandpass', freq: 2500, Q: 2 }, dest });
  return 0.14;
};

/** A snore: a slow low buzz in, and a breath out. */
SFX.snore = function snore(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'sawtooth', freq: 55 * pitch, when, duration: 0.9, volume: 0.16 * volume, env: E(0.3, 0.2, 0.8, 0.2), vibrato: { rate: 24, depth: 80 }, dest });
  s.noise({ when, duration: 0.9, volume: 0.08 * volume, filter: { type: 'lowpass', freq: 600 }, env: E(0.3, 0.2, 0.8, 0.2), dest });
  s.noise({ when: when + 1.1, duration: 0.7, volume: 0.12 * volume, filter: { type: 'bandpass', freq: 1400, Q: 0.7 }, env: E(0.1, 0.3, 0.5, 0.3), dest });
  return 1.9;
};

/** A generator pull-starting and catching: a rattle, then a steady low chug. */
SFX.generator = function generator(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.3, volume: 0.3 * volume, filter: { type: 'lowpass', freq: 1500, freqTo: 400, sweep: 0.3 }, env: E(0.01, 0.2, 0.3, 0.1), dest });
  for (let i = 0; i < 12; i++) {
    s.tone({ wave: 'square', freq: 48 * pitch, when: when + 0.35 + i * 0.12, duration: 0.08, volume: 0.18 * volume * Math.min(1, (i + 2) / 5), env: E(0.003, 0.05, 0.3, 0.02), dest });
  }
  return 1.9;
};

/** The generator dying: the chug slows and drops, a cough, and nothing. */
SFX.generator_die = function generator_die(s, { when, volume, pitch, dest }) {
  let t = 0;
  for (let i = 0; i < 9; i++) {
    s.tone({ wave: 'square', freq: (48 - i * 3) * pitch, when: when + t, duration: 0.08, volume: 0.18 * volume * (1 - i / 10), env: E(0.003, 0.05, 0.3, 0.02), dest });
    t += 0.12 + i * 0.03;
  }
  s.noise({ when: when + t, duration: 0.15, volume: 0.2 * volume, filter: { type: 'lowpass', freq: 800 }, env: E(0.005, 0.1, 0.2, 0.04), dest });
  return t + 0.25;
};

/** Ice in a glass: three small bright clinks, uneven. */
SFX.ice = function ice(s, { when, volume, pitch, dest }) {
  for (const [dt, f] of [[0, 1], [0.07, 1.25], [0.16, 0.9]]) {
    s.tone({ wave: 'sine', freq: 3136 * pitch * f, when: when + dt, duration: 0.08, volume: 0.14 * volume, env: E(0.001, 0.05, 0.2, 0.03), dest });
  }
  return 0.28;
};

/** An iron on a shirt: a small breath of steam. Chapter 5 opens on it, so the player knows the speakers work. */
SFX.iron_hiss = function iron_hiss(s, { when, volume, dest }) {
  s.noise({ when, duration: 0.55, volume: 0.14 * volume, filter: { type: 'highpass', freq: 3800 }, env: E(0.05, 0.2, 0.5, 0.25), dest });
  return 0.6;
};

/** Sticky, kneading: whir-clank, whir-clank, squeak, on the 3 3 3 2 2 at 138. */
SFX.whir_138 = function whir_138(s, { when, volume, pitch, dest }) {
  const step = 60 / 138 / 2;
  let at = 0;
  [3, 3, 3, 2, 2].forEach((n, i) => {
    const t = when + at * step;
    if (i < 4) {
      s.tone({ wave: 'sawtooth', freq: 110 * pitch, freqTo: 180 * pitch, when: t, duration: 0.12, volume: 0.07 * volume, env: E(0.02, 0.05, 0.6, 0.04), dest });
      s.noise({ when: t + 0.13, duration: 0.05, volume: 0.16 * volume, filter: { type: 'bandpass', freq: 2100, Q: 4 }, env: E(0.001, 0.03, 0.2, 0.02), dest });
    } else s.tone({ wave: 'sine', freq: 1700 * pitch, freqTo: 2300 * pitch, when: t, duration: 0.09, volume: 0.1 * volume, env: E(0.005, 0.04, 0.5, 0.03), dest });
    at += n;
  });
  return at * step;
};

/** A strip off the lint roller: a short dry rip that climbs. */
SFX.tape_peel = function tape_peel(s, { when, volume, dest }) {
  s.noise({ when, duration: 0.28, volume: 0.24 * volume, filter: { type: 'bandpass', freq: 1200, freqTo: 4200, sweep: 0.28, Q: 1.5 }, env: E(0.005, 0.1, 0.7, 0.05), dest });
  return 0.3;
};

/** Hmm-hmm. Two notes in Lucky's voice, the first two of the chapter. */
SFX.hum_two_notes = function hum_two_notes(s, { when, volume, pitch, dest }) {
  for (const [dt, f, len] of [[0, 293.66, 0.42], [0.5, 369.99, 0.75]]) {
    s.tone({ wave: 'triangle', freq: f * pitch, when: when + dt, duration: len, volume: 0.24 * volume, env: E(0.06, 0.1, 0.8, 0.15), vibrato: { rate: 5, depth: 12 }, dest });
    s.tone({ wave: 'sine', freq: f * 2 * pitch, when: when + dt, duration: len, volume: 0.05 * volume, env: E(0.06, 0.1, 0.7, 0.15), dest });
  }
  return 1.3;
};

/** The red grid coming on: a thin falling line, and the hum it leaves. */
SFX.grid_scan = function grid_scan(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'square', freq: 1760 * pitch, freqTo: 440 * pitch, when, duration: 0.5, volume: 0.07 * volume, env: E(0.01, 0.2, 0.5, 0.1), dest });
  s.tone({ wave: 'sawtooth', freq: 98 * pitch, when: when + 0.35, duration: 0.7, volume: 0.08 * volume, env: E(0.1, 0.2, 0.7, 0.3), dest });
  return 1.25;
};

/** A pair of glasses on a wooden floor. Once. */
SFX.glass_break = function glass_break(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.12, volume: 0.3 * volume, filter: { type: 'highpass', freq: 3000 }, env: E(0.001, 0.06, 0.3, 0.04), dest });
  for (const [dt, f] of [[0, 2637], [0.05, 3520], [0.11, 2093], [0.19, 4186]]) s.tone({ wave: 'sine', freq: f * pitch, when: when + dt, duration: 0.14, volume: 0.11 * volume, env: E(0.001, 0.08, 0.2, 0.05), dest });
  return 0.4;
};

/** A pen, dropped. It bounces. */
SFX.pen_drop = function pen_drop(s, { when, volume, pitch, dest }) {
  for (const [dt, v] of [[0, 1], [0.13, 0.6], [0.21, 0.35], [0.26, 0.2]]) s.tone({ wave: 'square', freq: 1400 * pitch, freqTo: 900 * pitch, when: when + dt, duration: 0.03, volume: 0.12 * volume * v, env: E(0.001, 0.015, 0.2, 0.01), dest });
  return 0.32;
};

/** The Osmium Dozen's one sound: a bad kick drum. A cardboard thump, a click that is too loud, and a rattle. */
SFX.osmium_kick = function osmium_kick(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'triangle', freq: 52 * pitch, slideFrom: 190 * pitch, slideTime: 0.05, when, duration: 0.16, volume: 0.75 * volume, env: E(0.001, 0.12, 0.2, 0.05), dest });
  s.noise({ when, duration: 0.02, volume: 0.5 * volume, filter: { type: 'bandpass', freq: 1800, Q: 2 }, dest });
  s.noise({ when: when + 0.05, duration: 0.12, volume: 0.18 * volume, filter: { type: 'bandpass', freq: 420, Q: 6 }, dest });
  return 0.26;
};

/** The mail slot: a brass flap, up and let go. */
SFX.mail_slot = function mail_slot(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.09, volume: 0.25 * volume, filter: { type: 'bandpass', freq: 1500 * pitch, Q: 4 }, dest });
  for (const [t, v] of [[0.22, 0.5], [0.29, 0.25], [0.34, 0.12]]) {
    s.tone({ wave: 'triangle', freq: 1180 * pitch, when: when + t, duration: 0.09, volume: v * volume, env: E(0.001, 0.06, 0.1, 0.03), dest });
    s.noise({ when: when + t, duration: 0.02, volume: v * volume, filter: { type: 'highpass', freq: 3000 }, dest });
  }
  return 0.5;
};

/** A glass-cutter, once around: a thin scrape that rises as the circle closes. */
SFX.glass_cutter = function glass_cutter(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.7, volume: 0.22 * volume, filter: { type: 'bandpass', freq: 4200 * pitch, freqTo: 6800 * pitch, sweep: 0.7, Q: 9 }, env: E(0.04, 0.2, 0.8, 0.08), dest });
  s.tone({ wave: 'triangle', freq: 2300 * pitch, slideFrom: 1900 * pitch, slideTime: 0.6, when, duration: 0.65, volume: 0.05 * volume, env: E(0.05, 0.2, 0.7, 0.08), dest });
  s.tone({ wave: 'triangle', freq: 3136 * pitch, when: when + 0.74, duration: 0.12, volume: 0.15 * volume, env: E(0.001, 0.08, 0.1, 0.04), dest });
  return 0.95;
};

/** The grapple: a cough of air, a line paying out, a small bite a long way off. */
SFX.grapple = function grapple(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.07, volume: 0.6 * volume, filter: { type: 'lowpass', freq: 1200 }, dest });
  s.noise({ when: when + 0.05, duration: 0.42, volume: 0.2 * volume, filter: { type: 'bandpass', freq: 2600 * pitch, freqTo: 900 * pitch, sweep: 0.4, Q: 5 }, env: E(0.01, 0.2, 0.7, 0.05), dest });
  s.tone({ wave: 'pulse', duty: 0.25, freq: 660 * pitch, when: when + 0.52, duration: 0.05, volume: 0.12 * volume, env: E(0.001, 0.04, 0.1, 0.02), dest });
  return 0.62;
};

/** KA-CLUNK: a cable, home. Two latches and the amp waking up under them. */
SFX.kaclunk = function kaclunk(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.03, volume: 0.5 * volume, filter: { type: 'bandpass', freq: 2200, Q: 2 }, dest });
  s.tone({ wave: 'triangle', freq: 70 * pitch, slideFrom: 170 * pitch, slideTime: 0.06, when: when + 0.12, duration: 0.18, volume: 0.9 * volume, env: E(0.001, 0.12, 0.2, 0.05), dest });
  s.noise({ when: when + 0.12, duration: 0.05, volume: 0.6 * volume, filter: { type: 'lowpass', freq: 1800 }, dest });
  s.tone({ wave: 'sawtooth', freq: 55 * pitch, when: when + 0.2, duration: 0.5, volume: 0.08 * volume, env: E(0.08, 0.2, 0.7, 0.2), dest });
  return 0.95;
};

/** KRRRRAAANNNGGGGG: the first chord in thirty days. The power chord's three notes, an octave under them, and all the time in the world. */
SFX.krrrraaannnggggg = function krrrraaannnggggg(s, { when, volume, pitch, dest }) {
  const out = s.ctx.createGain();
  out.gain.value = 0.55 * volume;
  out.connect(dest || s.dest);
  const shaper = makeDistortion(s.ctx, 24, out);
  const env = E(0.003, 0.9, 0.55, 0.7);
  let last = null;
  for (const [f, v] of [[82.41, 0.3], [123.47, 0.24], [164.81, 0.26], [246.94, 0.2], [329.63, 0.2]]) {
    last = s.tone({ wave: 'pulse', duty: 0.5, freq: f * pitch, slideFrom: f * pitch * 0.94, slideTime: 0.04, when, duration: 2.2, volume: v, env, vibrato: { rate: 5, depth: 9, delay: 0.7 }, dest: shaper });
  }
  s.tone({ wave: 'sawtooth', freq: 41.2 * pitch, when, duration: 2, volume: 0.25, env, dest: shaper });
  s.noise({ when, duration: 0.07, volume: 0.45, filter: { type: 'highpass', freq: 2200 }, dest: shaper });
  if (last) last.onended = () => { try { shaper.disconnect(); out.disconnect(); } catch (_) { /* noop */ } };
  return 3;
};

/** WOMMM: one low note through the floor, and the building going with it. */
SFX.lean_low = function lean_low(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'sawtooth', freq: 73.42 * pitch, slideFrom: 69.3 * pitch, slideTime: 0.6, when, duration: 1.5, volume: 0.22 * volume, env: E(0.12, 0.4, 0.7, 0.5), vibrato: { rate: 3, depth: 18 }, dest });
  s.tone({ wave: 'triangle', freq: 73.42 * pitch, slideFrom: 65 * pitch, slideTime: 0.5, when, duration: 1.5, volume: 0.6 * volume, env: E(0.08, 0.4, 0.7, 0.5), dest });
  s.noise({ when: when + 0.1, duration: 0.8, volume: 0.05 * volume, filter: { type: 'bandpass', freq: 900, Q: 3 }, env: E(0.2, 0.2, 0.5, 0.3), dest });
  return 2.1;
};

/** Everything in the room that is not nailed down, crossing it. */
SFX.lean_slide = function lean_slide(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.5, volume: 0.3 * volume, filter: { type: 'bandpass', freq: 380, freqTo: 700, sweep: 0.5, Q: 1.4 }, env: E(0.03, 0.2, 0.7, 0.08), dest });
  for (const [dt, v] of [[0.44, 1], [0.52, 0.6], [0.63, 0.35]]) {
    s.tone({ wave: 'triangle', freq: 95 * pitch, freqTo: 55 * pitch, when: when + dt, duration: 0.09, volume: 0.5 * v * volume, env: E(0.001, 0.06, 0.2, 0.03), dest });
    s.noise({ when: when + dt, duration: 0.03, volume: 0.25 * v * volume, filter: { type: 'bandpass', freq: 1900, Q: 2 }, dest });
  }
  return 0.8;
};

/** Twenty cups in one bag. */
SFX.cups = function cups(s, { when, volume, pitch, dest }) {
  [0, 0.06, 0.1, 0.19, 0.24, 0.36, 0.41, 0.55].forEach((dt, i) => s.tone({ wave: 'triangle', freq: (1100 + ((i * 337) % 700)) * pitch, when: when + dt, duration: 0.05, volume: 0.17 * volume * (1 - i * 0.08), env: E(0.001, 0.04, 0.1, 0.03), dest }));
  return 0.7;
};

/** A letter of the chord, landing in the sky. Iron, the size of a bus. */
SFX.letter_land = function letter_land(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'triangle', freq: 36.7 * pitch, slideFrom: 150 * pitch, slideTime: 0.09, when, duration: 1.2, volume: 0.9 * volume, env: E(0.001, 0.5, 0.35, 0.4), dest });
  for (const f of [73.42, 110, 146.83]) s.tone({ wave: 'sawtooth', freq: f * pitch, when, duration: 1.3, volume: 0.1 * volume, env: E(0.005, 0.7, 0.3, 0.4), dest });
  s.noise({ when, duration: 0.3, volume: 0.5 * volume, filter: { type: 'lowpass', freq: 900 }, env: E(0.001, 0.2, 0.2, 0.08), dest });
  s.tone({ wave: 'square', freq: 311 * pitch, when, duration: 0.35, volume: 0.06 * volume, env: E(0.001, 0.25, 0.1, 0.08), dest });
  return 1.8;
};

/** Rust, coming off in a sheet and hitting the roof. */
SFX.rust_sheet = function rust_sheet(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.3, volume: 0.22 * volume, filter: { type: 'bandpass', freq: 3200, freqTo: 1400, sweep: 0.3, Q: 2 }, env: E(0.004, 0.15, 0.5, 0.06), dest });
  for (const [dt, f] of [[0.26, 830], [0.31, 1240], [0.38, 710]]) s.tone({ wave: 'square', freq: f * pitch, when: when + dt, duration: 0.05, volume: 0.07 * volume, env: E(0.001, 0.04, 0.1, 0.02), dest });
  return 0.46;
};

/** Sticky, grinding: a bearing with no oil, and what it throws. */
SFX.sticky_spark = function sticky_spark(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'sawtooth', freq: 210 * pitch, freqTo: 330 * pitch, when, duration: 0.32, volume: 0.1 * volume, env: E(0.01, 0.1, 0.7, 0.05), vibrato: { rate: 26, depth: 90 }, dest });
  for (const dt of [0.02, 0.09, 0.13, 0.22, 0.3]) s.noise({ when: when + dt, duration: 0.025, volume: 0.3 * volume, filter: { type: 'highpass', freq: 4200 }, dest });
  return 0.4;
};

/** The yacht: it is a yacht, it is a line, it is nothing. */
SFX.yacht_jump = function yacht_jump(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'sine', freq: 180 * pitch, freqTo: 1900 * pitch, when, duration: 0.7, volume: 0.22 * volume, env: E(0.1, 0.2, 0.8, 0.04), dest });
  s.noise({ when, duration: 0.7, volume: 0.12 * volume, filter: { type: 'bandpass', freq: 500, freqTo: 5200, sweep: 0.7, Q: 2 }, env: E(0.2, 0.1, 0.9, 0.03), dest });
  s.tone({ wave: 'sine', freq: 3520 * pitch, when: when + 0.74, duration: 0.3, volume: 0.1 * volume, env: E(0.001, 0.2, 0.1, 0.08), dest });
  return 1.12;
};

/** The pod door: a seal letting go, and the air with it. The first sound in thirty seconds. */
SFX.pod_air = function pod_air(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'triangle', freq: 120 * pitch, freqTo: 80 * pitch, when, duration: 0.08, volume: 0.35 * volume, env: E(0.001, 0.05, 0.2, 0.02), dest });
  s.noise({ when: when + 0.06, duration: 1, volume: 0.2 * volume, filter: { type: 'bandpass', freq: 2600, freqTo: 700, sweep: 1, Q: 1 }, env: E(0.02, 0.4, 0.5, 0.35), dest });
  return 1.45;
};

/** The Adjuster's stamp on a hit too small to mention: rubber, ink, DENIED. */
SFX.adjuster_stamp = function adjuster_stamp(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'triangle', freq: 160 * pitch, freqTo: 70 * pitch, when, duration: 0.09, volume: 0.7 * volume, env: E(0.001, 0.06, 0.2, 0.03), dest });
  s.noise({ when, duration: 0.04, volume: 0.35 * volume, filter: { type: 'lowpass', freq: 1500 }, dest });
  s.noise({ when: when + 0.12, duration: 0.06, volume: 0.08 * volume, filter: { type: 'bandpass', freq: 2400, Q: 3 }, dest });
  return 0.2;
};

/** A clause going solid: a run of letters setting like glass, then the weight of it. */
SFX.clause_solid = function clause_solid(s, { when, volume, pitch, dest }) {
  [1568, 1976, 2349, 2960].forEach((f, i) => s.tone({ wave: 'pulse', duty: 0.125, freq: f * pitch, when: when + i * 0.028, duration: 0.05, volume: 0.13 * volume, env: E(0.001, 0.03, 0.2, 0.02), dest }));
  s.tone({ wave: 'triangle', freq: 196 * pitch, freqTo: 82 * pitch, when: when + 0.12, duration: 0.14, volume: 0.6 * volume, env: E(0.001, 0.1, 0.3, 0.04), dest });
  s.noise({ when: when + 0.12, duration: 0.05, volume: 0.22 * volume, filter: { type: 'lowpass', freq: 2200 }, dest });
  return 0.3;
};

/** A cloth on a cushion. */
SFX.cloth_pat = function cloth_pat(s, { when, volume, dest }) {
  s.noise({ when, duration: 0.09, volume: 0.22 * volume, filter: { type: 'lowpass', freq: 900 }, env: E(0.008, 0.05, 0.3, 0.03), dest });
  s.noise({ when: when + 0.13, duration: 0.2, volume: 0.07 * volume, filter: { type: 'bandpass', freq: 1900, Q: 1 }, env: E(0.05, 0.08, 0.5, 0.06), dest });
  return 0.38;
};

/** A frame of film stops in front of a lamp. */
SFX.film_burn = function film_burn(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'sawtooth', freq: 40 * pitch, slideFrom: 180 * pitch, slideTime: 0.5, when, duration: 0.5, volume: 0.2 * volume, env: E(0.004, 0.2, 0.5, 0.1), dest });
  s.noise({ when: when + 0.25, duration: 0.7, volume: 0.32 * volume, filter: { type: 'bandpass', freq: 700, freqTo: 3400, sweep: 0.6, Q: 0.8 }, env: E(0.2, 0.2, 0.6, 0.2), dest });
  for (const dt of [0.4, 0.52, 0.58, 0.71]) s.noise({ when: when + dt, duration: 0.02, volume: 0.4 * volume, filter: { type: 'highpass', freq: 3000 }, dest });
  return 1.1;
};

/** Two full seconds of somebody breathing in. */
SFX.inhale = function inhale(s, { when, volume, dest }) {
  s.noise({ when, duration: 1.9, volume: 0.3 * volume, filter: { type: 'bandpass', freq: 420, freqTo: 2600, sweep: 1.8, Q: 1.2 }, env: E(1.2, 0.2, 0.9, 0.08), dest });
  s.noise({ when, duration: 0.5, volume: 0.12 * volume, filter: { type: 'bandpass', freq: 520, Q: 1 }, env: E(0.03, 0.3, 0.3, 0.2), dest }); // the mouth opening
  return 2;
};

/** A road sign, hit with a hammer. */
SFX.hammer = function hammer(s, { when, volume, pitch, dest }) {
  [830, 1240, 2110].forEach((f, i) => s.tone({ wave: 'triangle', freq: f * pitch, when, duration: 0.3 - i * 0.07, volume: (0.34 - i * 0.08) * volume, env: E(0.001, 0.16, 0.12, 0.1), dest }));
  s.noise({ when, duration: 0.03, volume: 0.35 * volume, filter: { type: 'bandpass', freq: 2600, Q: 1 }, dest });
  return 0.36;
};

/** A joint takes: a hiss, and a tick as it sets. */
SFX.solder = function solder(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.4, volume: 0.2 * volume, filter: { type: 'highpass', freq: 4200 }, env: E(0.01, 0.12, 0.5, 0.2), dest });
  s.tone({ wave: 'pulse', duty: 0.125, freq: 2093 * pitch, when: when + 0.36, duration: 0.03, volume: 0.12 * volume, env: E(0.001, 0.02, 0.1, 0.01), dest });
  return 0.46;
};

/** A hubcap, touched. It rings longer than it should. */
SFX.hubcap_bell = function hubcap_bell(s, { when, volume, pitch, dest }) {
  [392, 1011, 1623, 2370].forEach((f, i) => s.tone({ wave: 'sine', freq: f * pitch, when, duration: 1.5 - i * 0.28, volume: (0.3 - i * 0.06) * volume, env: E(0.002, 0.7, 0.2, 0.5), vibrato: { rate: 5 + i, depth: 9 }, dest }));
  return 2.05;
};

/** One key on a synth that came with a couch. `pitch` picks the note (audio/songs/four_notes_stem.js). A3 as it stands. */
SFX.synth_key = function synth_key(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'pulse', duty: 0.25, freq: 220 * pitch, when, duration: 0.9, volume: 0.32 * volume, env: E(0.004, 0.4, 0.3, 0.4), dest });
  s.tone({ wave: 'sine', freq: 110 * pitch, when, duration: 0.8, volume: 0.22 * volume, env: E(0.01, 0.4, 0.3, 0.3), dest });
  return 1.35;
};

/** A badge camera. No shutter: a tick, and the light. */
SFX.badge_flash = function badge_flash(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'pulse', duty: 0.125, freq: 2637 * pitch, when, duration: 0.03, volume: 0.16 * volume, env: E(0.001, 0.02, 0.1, 0.01), dest });
  s.noise({ when: when + 0.04, duration: 0.3, volume: 0.22 * volume, filter: { type: 'highpass', freq: 5200, freqTo: 900, sweep: 0.3 }, env: E(0.001, 0.12, 0.2, 0.15), dest });
  return 0.5;
};

/** The swarm agrees: a rubber stamp and a small bright yes. */
SFX.stamp_accepted = function stamp_accepted(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.05, volume: 0.5 * volume, filter: { type: 'lowpass', freq: 900 }, dest });
  s.tone({ wave: 'triangle', freq: 90 * pitch, slideFrom: 180 * pitch, slideTime: 0.04, when, duration: 0.08, volume: 0.5 * volume, env: E(0.001, 0.05, 0.2, 0.03), dest });
  for (const [dt, f] of [[0.09, 988], [0.16, 1319]]) s.tone({ wave: 'pulse', duty: 0.25, freq: f * pitch, when: when + dt, duration: 0.07, volume: 0.12 * volume, env: E(0.002, 0.03, 0.5, 0.03), dest });
  return 0.3;
};

/** WRAAANG: eight strings and a hubcap, once, all of it. */
SFX.wraaang = function wraaang(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.2, volume: 0.6 * volume, filter: { type: 'lowpass', freq: 3000, freqTo: 400, sweep: 0.2 }, dest });
  [82.4, 123.5, 164.8, 207.7, 246.9, 329.6].forEach((f, i) => s.tone({ wave: 'sawtooth', freq: f * pitch, slideFrom: f * 0.7 * pitch, slideTime: 0.12, when: when + i * 0.012, duration: 1.6, volume: 0.13 * volume, env: E(0.002, 0.8, 0.4, 0.6), vibrato: { rate: 5, depth: 30, delay: 0.3 }, dest }));
  [392, 1011, 1623].forEach((f, i) => s.tone({ wave: 'sine', freq: f * pitch, when: when + 0.05, duration: 2 - i * 0.4, volume: (0.2 - i * 0.05) * volume, env: E(0.002, 0.8, 0.25, 0.6), vibrato: { rate: 6 + i, depth: 14 }, dest }));
  return 2.7;
};

// ---- The PUNK meter's own ----

/** A spring let go of. */
SFX.boing = function boing(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'triangle', freq: 330 * pitch, slideFrom: 110 * pitch, slideTime: 0.16, when, duration: 0.34, volume: 0.5 * volume, env: E(0.002, 0.2, 0.4, 0.1), vibrato: { rate: 24, depth: 220 }, dest });
  s.tone({ wave: 'pulse', duty: 0.25, freq: 660 * pitch, slideFrom: 220 * pitch, slideTime: 0.16, when, duration: 0.26, volume: 0.08 * volume, env: E(0.002, 0.16, 0.3, 0.08), vibrato: { rate: 24, depth: 220 }, dest });
  return 0.46;
};

/** A bulb horn, twice. */
SFX.honk = function honk(s, { when, volume, pitch, dest }) {
  for (const [dt, f, d] of [[0, 233, 0.09], [0.14, 185, 0.16]]) {
    s.tone({ wave: 'sawtooth', freq: f * pitch, slideFrom: f * 0.8 * pitch, slideTime: 0.03, when: when + dt, duration: d, volume: 0.24 * volume, env: E(0.008, 0.05, 0.8, 0.03), dest });
    s.tone({ wave: 'pulse', duty: 0.125, freq: f * 2.01 * pitch, when: when + dt, duration: d, volume: 0.12 * volume, env: E(0.008, 0.05, 0.8, 0.03), dest });
  }
  return 0.36;
};

/** A slide whistle, going up: somebody has left the ground. */
SFX.slide_up = function slide_up(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'sine', freq: 1760 * pitch, slideFrom: 440 * pitch, slideTime: 0.32, when, duration: 0.34, volume: 0.28 * volume, env: E(0.02, 0.08, 0.9, 0.04), vibrato: { rate: 10, depth: 25 }, dest });
  return 0.4;
};

/** Custard, at speed. */
SFX.splat = function splat(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.14, volume: 0.5 * volume, filter: { type: 'lowpass', freq: 2400, freqTo: 300, sweep: 0.14 }, env: E(0.001, 0.09, 0.3, 0.04), dest });
  s.tone({ wave: 'triangle', freq: 70 * pitch, slideFrom: 260 * pitch, slideTime: 0.08, when, duration: 0.12, volume: 0.5 * volume, env: E(0.001, 0.08, 0.2, 0.03), dest });
  for (const [dt, f] of [[0.16, 520], [0.24, 390]]) s.tone({ wave: 'sine', freq: f * 0.5 * pitch, slideFrom: f * pitch, slideTime: 0.04, when: when + dt, duration: 0.05, volume: 0.18 * volume, env: E(0.001, 0.03, 0.2, 0.02), dest });
  return 0.32;
};

/** Eighty-eight keys, all of them, once. */
SFX.piano_crash = function piano_crash(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.18, volume: 0.45 * volume, filter: { type: 'lowpass', freq: 900 }, dest });
  [55, 77.8, 110, 164.8, 233.1, 311.1, 440, 622.3, 932.3].forEach((f, i) => s.tone({ wave: 'triangle', freq: f * pitch, when: when + i * 0.008, duration: 0.7, volume: 0.15 * volume, env: E(0.001, 0.45, 0.15, 0.25), dest }));
  [1244, 1661, 988].forEach((f, i) => s.tone({ wave: 'triangle', freq: f * pitch, when: when + 0.25 + i * 0.09, duration: 0.08, volume: 0.1 * volume, env: E(0.001, 0.06, 0.1, 0.05), dest }));
  return 1.05;
};

/** The cow has seen all this before. */
SFX.moo = function moo(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'sawtooth', freq: 116 * pitch, slideFrom: 164 * pitch, slideTime: 0.4, when, duration: 0.52, volume: 0.2 * volume, env: E(0.06, 0.1, 0.9, 0.12), vibrato: { rate: 6, depth: 30 }, dest });
  s.tone({ wave: 'triangle', freq: 58 * pitch, slideFrom: 82 * pitch, slideTime: 0.4, when, duration: 0.52, volume: 0.4 * volume, env: E(0.06, 0.1, 0.9, 0.12), dest });
  return 0.7;
};

/** Ten pins. */
SFX.strike = function strike(s, { when, volume, pitch, dest }) {
  [0, 0.02, 0.05, 0.07, 0.11, 0.16, 0.22, 0.31].forEach((dt, i) => {
    s.tone({ wave: 'triangle', freq: (520 + ((i * 211) % 430)) * pitch, when: when + dt, duration: 0.05, volume: 0.32 * volume * (1 - i * 0.09), env: E(0.001, 0.035, 0.1, 0.03), dest });
    s.noise({ when: when + dt, duration: 0.02, volume: 0.22 * volume * (1 - i * 0.09), filter: { type: 'bandpass', freq: 1500, Q: 2 }, dest });
  });
  return 0.42;

};

/** A cash register (the price gun, docs/MANUAL_SECRETS_DESIGN.md): two keys, the drawer, the bell. */
SFX.register = function register(s, { when, volume, pitch, dest }) {
  for (const [i, f] of [[0, 1700], [0.05, 1500]]) {
    s.noise({ when: when + i, duration: 0.012, volume: 0.35 * volume, filter: { type: 'highpass', freq: 2500 }, dest });
    s.tone({ wave: 'triangle', freq: f * pitch, when: when + i, duration: 0.012, volume: 0.2 * volume, env: E(0.001, 0.008, 0.3, 0.01), dest });
  }
  s.noise({ when: when + 0.12, duration: 0.09, volume: 0.3 * volume, filter: { type: 'lowpass', freq: 700 }, dest });
  s.tone({ wave: 'triangle', freq: 110 * pitch, slideFrom: 170 * pitch, slideTime: 0.06, when: when + 0.12, duration: 0.09, volume: 0.4 * volume, env: E(0.001, 0.07, 0.2, 0.04), dest });
  s.tone({ wave: 'triangle', freq: 2093 * pitch, when: when + 0.2, duration: 0.5, volume: 0.4 * volume, env: E(0.001, 0.12, 0.35, 0.3), dest });
  s.tone({ wave: 'pulse', duty: 0.125, freq: 4186 * pitch, when: when + 0.2, duration: 0.3, volume: 0.08 * volume, env: E(0.001, 0.1, 0.2, 0.2), dest });
  return 1.05;
};

/** Kurt's chord, from a long way off (Chapter 8): a low D with nothing sharp left on it. */
SFX.kurt_chord_far = function kurt_chord_far(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'triangle', freq: 73.4 * pitch, when, duration: 1.1, volume: 0.6 * volume, env: E(0.01, 0.6, 0.4, 0.6), dest });
  s.tone({ wave: 'sawtooth', freq: 73.4 * pitch, when, duration: 0.7, volume: 0.14 * volume, env: E(0.01, 0.4, 0.3, 0.4), dest });
  s.tone({ wave: 'sine', freq: 110 * pitch, when, duration: 1, volume: 0.22 * volume, env: E(0.03, 0.6, 0.3, 0.5), dest });
  return 1.7;
};

/** Kurt, one note: he has heard something he knows. */
SFX.kurt_note = function kurt_note(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'triangle', freq: 87.3 * pitch, when, duration: 1.3, volume: 0.6 * volume, env: E(0.05, 0.5, 0.7, 0.7), dest });
  s.tone({ wave: 'sine', freq: 174.6 * pitch, when: when + 0.05, duration: 1.1, volume: 0.2 * volume, env: E(0.1, 0.5, 0.5, 0.6), dest });
  return 2;
};

/** A building coming down where it belongs. */
SFX.landmark_thud = function landmark_thud(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'sine', freq: 38 * pitch, slideFrom: 110 * pitch, slideTime: 0.12, when, duration: 0.5, volume: 1 * volume, env: E(0.001, 0.3, 0.3, 0.3), dest });
  s.noise({ when, duration: 0.18, volume: 0.6 * volume, filter: { type: 'lowpass', freq: 420 }, dest });
  s.noise({ when: when + 0.12, duration: 0.5, volume: 0.16 * volume, filter: { type: 'lowpass', freq: 1400 }, dest });
  return 0.9;
};

/** And one going back up. */
SFX.landmark_lift = function landmark_lift(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'triangle', freq: 130 * pitch, slideFrom: 55 * pitch, slideTime: 0.5, when, duration: 0.5, volume: 0.4 * volume, env: E(0.05, 0.3, 0.5, 0.2), dest });
  s.noise({ when, duration: 0.45, volume: 0.12 * volume, filter: { type: 'bandpass', freq: 700 }, dest });
  return 0.7;
};

/** Late: it lands on a corner and slides. */
SFX.landmark_scrape = function landmark_scrape(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'sine', freq: 52 * pitch, slideFrom: 90 * pitch, slideTime: 0.08, when, duration: 0.2, volume: 0.6 * volume, env: E(0.001, 0.12, 0.3, 0.1), dest });
  for (let i = 0; i < 5; i++) s.noise({ when: when + 0.06 + i * 0.06, duration: 0.05, volume: 0.26 * volume, filter: { type: 'bandpass', freq: (900 - i * 90) * pitch }, dest });
  return 0.5;
};

/** One key goes down and stays down. */
SFX.drone_on = function drone_on(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'pulse', duty: 0.5, freq: 220 * pitch, when, duration: 1, volume: 0.2 * volume, env: E(0.15, 0.3, 0.8, 0.5), dest });
  s.tone({ wave: 'sine', freq: 110 * pitch, when, duration: 1, volume: 0.25 * volume, env: E(0.15, 0.3, 0.8, 0.5), dest });
  return 1.5;
};

/** The slow beat, missed: a string that did not get to ring. */
SFX.slow_miss = function slow_miss(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'sawtooth', freq: 98 * pitch, slideFrom: 110 * pitch, slideTime: 0.1, when, duration: 0.1, volume: 0.25 * volume, env: E(0.002, 0.06, 0.2, 0.05), dest });
  s.noise({ when, duration: 0.05, volume: 0.2 * volume, filter: { type: 'bandpass', freq: 500 }, dest });
  return 0.2;
};

/** The raffle drum, winding down: a ratchet that loses interest. */
SFX.crank = function crank(s, { when, volume, pitch, dest }) {
  let t = when;
  for (let i = 0; i < 9; i++) {
    s.noise({ when: t, duration: 0.03, volume: 0.4 * volume, filter: { type: 'bandpass', freq: (1500 - i * 60) * pitch, Q: 3 }, dest });
    t += 0.05 + i * 0.012;
  }
  return 0.95;
};

/** The ground, going. */
SFX.ground_crack = function ground_crack(s, { when, volume, pitch, dest }) {
  s.noise({ when, duration: 0.07, volume: 0.7 * volume, filter: { type: 'highpass', freq: 900 }, dest });
  s.tone({ wave: 'sine', freq: 34 * pitch, slideFrom: 80 * pitch, slideTime: 0.3, when: when + 0.04, duration: 0.7, volume: 0.8 * volume, env: E(0.004, 0.4, 0.4, 0.3), dest });
  for (const [i, f] of [[0.16, 1200], [0.27, 700], [0.42, 420]]) s.noise({ when: when + i, duration: 0.06, volume: 0.3 * volume, filter: { type: 'lowpass', freq: f }, dest });
  return 1;
};

// ---------------------------------------------------------------------------
// Chapter 9, Planet California (docs/chapters/CH09_DESIGN.md "Audio").
// ---------------------------------------------------------------------------

/** One turn of a ratchet: six dry clicks, and the seventh one that means it is tight. */
SFX.ratchet = function ratchet(s, { when, volume, pitch, dest }) {
  for (let i = 0; i < 6; i++) s.noise({ when: when + i * 0.055, duration: 0.018, volume: 0.32 * volume, filter: { type: 'bandpass', freq: (2300 + i * 90) * pitch, Q: 4 }, dest });
  s.noise({ when: when + 0.38, duration: 0.04, volume: 0.5 * volume, filter: { type: 'bandpass', freq: 1300 * pitch, Q: 3 }, dest });
  return 0.45;
};

/** A bolt lands in a palm with others: two small bells that do not agree. */
SFX.bolt_clink = function bolt_clink(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'triangle', freq: 2093 * pitch, when, duration: 0.14, volume: 0.26 * volume, env: E(0.001, 0.12, 0, 0.02), dest });
  s.tone({ wave: 'sine', freq: 3322 * pitch, when: when + 0.05, duration: 0.18, volume: 0.14 * volume, env: E(0.001, 0.15, 0, 0.02), dest });
  return 0.28;
};

/** Somebody touched the car: two tones, four times, and nobody comes. */
SFX.car_alarm = function car_alarm(s, { when, volume, pitch, dest }) {
  for (let i = 0; i < 8; i++) s.tone({ wave: 'pulse', duty: 0.25, freq: (i % 2 ? 740 : 988) * pitch, when: when + i * 0.13, duration: 0.11, volume: 0.17 * volume, env: E(0.004, 0.03, 0.8, 0.01), dest });
  return 1.1;
};

/** The tubes over the storage units (the map `ambient`): mains hum an octave up, and one tube that ticks. */
SFX.tube_light = function tube_light(s, { when, volume, pitch, dest }) {
  s.tone({ wave: 'triangle', freq: 120 * pitch, when, duration: 1.6, volume: 0.05 * volume, env: E(0.2, 0.2, 0.8, 0.2), dest });
  s.tone({ wave: 'sine', freq: 240 * pitch, when, duration: 1.6, volume: 0.025 * volume, env: E(0.2, 0.2, 0.8, 0.2), dest });
  for (const t of [0.7, 0.78]) s.noise({ when: when + t, duration: 0.008, volume: 0.1 * volume, filter: { type: 'highpass', freq: 4000 }, dest });
  return 1.8; // gate 1.6 s + 0.2 s release
};

/** Every SFX name: ARCHITECTURE.md's twenty, then the Chapter 1 additions, then Chapter 2's fourteen, then Chapter 3's, then Chapter 4's, then Chapter 5's, then Chapter 6's, then Chapter 7's, then Chapter 8's, then Chapter 9's, then the PUNK meter's. */
export const SFX_NAMES = Object.freeze([
  'cursor', 'confirm', 'cancel', 'text_blip', 'hit', 'crit', 'miss', 'squelch', 'slime_pop', 'kraaang',
  'level_up', 'item', 'door', 'sneeze', 'feedback', 'drum_hit', 'cymbal', 'ko', 'flee', 'save',
  'caption_tick', 'count_click', 'stick_click', 'eject', 'static_burst', 'crash', 'pedal_stomp', 'coffee_spill', 'sparks', 'roof_peel',
  'wall_blow', 'mohawk_pop', 'intercom_buzz', 'glitch', 'thud', 'door_slam', 'unplug', 'pop_x3', 'amp_hum', 'krathoom', 'doom', 'crack',
  'thud_word', 'thud_low', 'van_keys', 'tear', 'toon_up', 'gears', 'splash', 'phone_ring', 'click', 'drone_whine', 'power_chord', 'hair_back', 'rubble',
  'chair', 'jukebox_1', 'jukebox_2', 'jukebox_3', 'jukebox_4', 'wind', 'fall_whistle',
  'rail_chime', 'pa_ding', 'rail_clack',
  'thruster', 'door_soft', 'toll_chime', 'bonk_hull', 'validate', 'squelch_big', 'fuzz_click', 'lock_on', 'zap', 'roof_boom',
  'rifle_clatter', 'clipboard_slap', 'phone_buzz', 'crash_big',
  'shush', 'letter_on', 'squeak', 'tick', 'stamp', 'whisper', 'page_turn',
  'tick_138', 'table_clack', 'stool_scrape', 'tin_clank', 'scribble', 'book_slide',
  'dock_clunk', 'schluck', 'golf_clap', 'slide_click', 'door_whoosh', 'bark_pro', 'door_unlock', 'cloche', 'laser_hum', 'glass_hum',
  'crack_small', 'crack_big', 'gasp',
  'bark_wall', 'wire_strip', 'laser_arm', 'kaboom', 'cough', 'fist_bump', 'amp_drag', 'breath_big', 'syllable_whiff',
  'buzzer', 'glass_tap', 'latch', 'snore', 'generator', 'generator_die', 'ice',
  'iron_hiss', 'whir_138', 'tape_peel', 'hum_two_notes', 'grid_scan', 'glass_break', 'pen_drop', 'osmium_kick',
  'mail_slot', 'glass_cutter', 'grapple', 'kaclunk', 'krrrraaannnggggg',
  'lean_low', 'lean_slide', 'cups', 'letter_land', 'rust_sheet', 'sticky_spark', 'yacht_jump', 'pod_air', 'adjuster_stamp', 'clause_solid', 'cloth_pat',
  'film_burn', 'inhale', 'hammer', 'solder', 'hubcap_bell',
  'synth_key', 'badge_flash', 'stamp_accepted', 'wraaang',
  'boing', 'honk', 'slide_up', 'splat', 'piano_crash', 'moo', 'strike',
  'register',
  'kurt_chord_far', 'kurt_note', 'landmark_thud', 'landmark_lift', 'landmark_scrape', 'drone_on', 'slow_miss', 'ground_crack', 'crank',
  'ratchet', 'bolt_clink', 'car_alarm', 'tube_light',
]);

export default SFX;
