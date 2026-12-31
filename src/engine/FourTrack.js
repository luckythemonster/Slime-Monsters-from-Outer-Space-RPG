// The four-track (docs/ARCHITECTURE.md section 7, "The four-track"): the player's own songs. Pure rules, no Phaser and
// no DOM: what a tape holds, what each time signature is, how an edit changes a part, and how a tape becomes a song the
// Sequencer plays. The page is ui/FourTrackPage.js; ui/FourTrack.js opens it.
//
// A tape: { title, bpm, key, scale, voices: { guitar, lead, bass, drums: { meter, parts: [A, B, C, D], chain } } }
//   a part is LONGEST steps, however many its bar shows, so changing a time signature never throws a note away
//   a note step is 0 (rest), HOLD (the note before carries on) or 1 to ROWS (a row of the scale, from the bottom)
//   a drum step is a set of bits, one for each row of DRUMS
//   a chain is CHAIN places, each a part's number or -1. A -1 before the last part is a bar of rest
//
// Every voice loops by itself. They share one grid, TICKS to a quarter note, and nothing else.

export const TAPES_KEY = 'smfos.songs';
export const TAPES = 6;
export const PARTS = 'ABCD';
export const CHAIN = 8;
export const ROWS = 12;
export const HOLD = -1;
export const LONGEST = 26;
export const TICKS = 12;
export const BPM = { min: 60, max: 240, step: 5, start: 150 };
const TITLE_MAX = 12;

/** The voices. `base` is the midi note of row 1 in the key of C. */
export const VOICES = [
  { id: 'guitar', label: 'GUITAR', base: 60, wave: 'pulse', duty: 0.5, volume: 0.34, env: { attack: 0.003, decay: 0.03, sustain: 0.85, release: 0.025 } },
  { id: 'lead', label: 'LEAD', base: 72, wave: 'pulse', duty: 0.25, volume: 0.24, vibrato: { rate: 6, depth: 14, delay: 0.12 } },
  { id: 'bass', label: 'BASS', base: 48, wave: 'triangle', volume: 0.55, env: { attack: 0.003, decay: 0.02, sustain: 0.9, release: 0.02 } },
  { id: 'drums', label: 'DRUMS', wave: 'noise', volume: 0.32 },
];

/** The kit, bottom row first. Each is a voice of its own in the song, so a kick and a hat can land together. */
export const DRUMS = [
  { token: 'k', label: 'KIK' }, { token: 's', label: 'SNR' }, { token: 'h', label: 'HAT' }, { token: 'o', label: 'OPN' }, { token: 'c', label: 'CRS' },
];

/** The time signatures: steps to a bar, grid ticks to a step, and how the steps group. The last two are in triplets. */
export const METERS = [
  { id: '4/4', steps: 16, every: 3, groups: [4, 4, 4, 4] },
  { id: '3/4', steps: 12, every: 3, groups: [4, 4, 4] },
  { id: '5/4', steps: 20, every: 3, groups: [4, 4, 4, 4, 4] },
  { id: '6/8', steps: 12, every: 3, groups: [6, 6] },
  { id: '7/8', steps: 14, every: 3, groups: [4, 4, 6] },
  { id: '13/8', steps: 26, every: 3, groups: [6, 6, 6, 4, 4] },
  { id: '4/4 T', steps: 12, every: 4, groups: [3, 3, 3, 3] },
  { id: '3/4 T', steps: 9, every: 4, groups: [3, 3, 3] },
];
/** The only one Sticky plays (docs/STORY_BIBLE.md). */
export const STICKY_METER = '13/8';

export const KEY_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const SCALES = [
  { id: 'MINOR FIVE', notes: [0, 3, 5, 7, 10] },
  { id: 'MAJOR FIVE', notes: [0, 2, 4, 7, 9] },
  { id: 'BLUES', notes: [0, 3, 5, 6, 7, 10] },
  { id: 'MINOR', notes: [0, 2, 3, 5, 7, 8, 10] },
  { id: 'MAJOR', notes: [0, 2, 4, 5, 7, 9, 11] },
  { id: 'WHOLE TONE', notes: [0, 2, 4, 6, 8, 10] },
  { id: 'ALL TWELVE', notes: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
];

export const meterOf = (id) => METERS.find((m) => m.id === id) || METERS[0];
export const barTicks = (m) => m.steps * m.every;
export const voiceDef = (id) => VOICES.find((v) => v.id === id);

/** The steps of a bar that start a group. */
export function groupStarts(m) {
  const out = [];
  let at = 0;
  for (const g of m.groups) { out.push(at); at += g; }
  return out;
}

/** What a voice plays in: its own time signature, or Sticky's when Sticky is on the drums. */
export const playedMeter = (tape, id, sticky = false) => meterOf(id === 'drums' && sticky ? STICKY_METER : tape.voices[id].meter);

/** The note name of a row ("D#4"). */
export function rowNote(tape, id, row) {
  const { notes } = SCALES[tape.scale];
  // E is the bottom of the range, as it is on the guitar: the keys above it are lower than C, not higher.
  const root = voiceDef(id).base + (tape.key >= 4 ? tape.key - 12 : tape.key);
  const midi = root + 12 * Math.floor((row - 1) / notes.length) + notes[(row - 1) % notes.length];
  return `${KEY_NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;
}

// ---- tapes ------------------------------------------------------------------------------------------------------

const blankPart = () => Array.from({ length: LONGEST }, () => 0);
const chainOf = (...at) => Array.from({ length: CHAIN }, (_, i) => at[i] ?? -1);

/** A new tape: one part each, and a beat already on the drums, so PLAY is never silence. */
export function blankTape(n = 1, sticky = false) {
  const voices = {};
  for (const v of VOICES) voices[v.id] = { meter: '4/4', parts: Array.from(PARTS, blankPart), chain: chainOf(0) };
  const beat = voices.drums.parts[0];
  const m = meterOf(sticky ? STICKY_METER : '4/4');
  groupStarts(m).forEach((s, i) => { beat[s] |= i % 2 ? 2 : 1; });
  for (let s = 0; s < m.steps; s += 2) beat[s] |= 4;
  return { title: `SONG ${n}`, bpm: BPM.start, key: 4, scale: 0, voices };
}

const intIn = (v, lo, hi, fallback) => (Number.isInteger(v) && v >= lo && v <= hi ? v : fallback);

/** Whatever was stored, made into a tape that plays, or null when it is not one. */
export function normalizeTape(obj, n = 1) {
  if (!obj || typeof obj !== 'object' || !obj.voices || typeof obj.voices !== 'object') return null;
  const out = blankTape(n);
  if (typeof obj.title === 'string') out.title = cleanTitle(obj.title) || out.title;
  out.bpm = intIn(obj.bpm, BPM.min, BPM.max, out.bpm);
  out.key = intIn(obj.key, 0, 11, out.key);
  out.scale = intIn(obj.scale, 0, SCALES.length - 1, out.scale);
  for (const v of VOICES) {
    const from = obj.voices[v.id] || {};
    const [lo, hi] = v.id === 'drums' ? [0, 2 ** DRUMS.length - 1] : [HOLD, ROWS];
    out.voices[v.id] = {
      meter: METERS.some((m) => m.id === from.meter) ? from.meter : '4/4',
      parts: Array.from(PARTS, (_, p) => Array.from({ length: LONGEST }, (__, s) => intIn(from.parts?.[p]?.[s], lo, hi, 0))),
      chain: Array.from({ length: CHAIN }, (_, i) => intIn(from.chain?.[i], -1, PARTS.length - 1, -1)),
    };
  }
  return out;
}

export const cleanTitle = (t) => String(t ?? '').toUpperCase().replace(/[^A-Z0-9 ]/g, '').replace(/ +/g, ' ').trim().slice(0, TITLE_MAX);

/** Every tape on this machine: TAPES places, null where the tape is blank. */
export function readTapes(storage) {
  let list = null;
  try { list = JSON.parse(storage.getItem(TAPES_KEY)); } catch { /* no store, or nothing in it */ }
  return Array.from({ length: TAPES }, (_, i) => normalizeTape(Array.isArray(list) ? list[i] : null, i + 1));
}

/** Write them all. False when the store would not take them. */
export function writeTapes(storage, tapes) {
  try { storage.setItem(TAPES_KEY, JSON.stringify(tapes)); return true; } catch { return false; }
}

/** True once any page on this machine has Sticky in the band. From then on he is the drummer. */
export function stickyOnKit(state, slots = 9) {
  for (let slot = 1; slot <= slots; slot++) if (((state && state.peekSave(slot)) || {}).party?.includes('sticky')) return true;
  return false;
}

// ---- edits ------------------------------------------------------------------------------------------------------

/** Where the note that sounds on `step` begins, or -1 for a rest. */
export function headOf(part, step) {
  let s = step;
  while (s > 0 && part[s] === HOLD) s--;
  return part[s] > 0 ? s : -1;
}

/** How many steps a note lasts, inside a bar of `steps`. */
export function lengthAt(part, head, steps) {
  let n = 1;
  while (head + n < steps && part[head + n] === HOLD) n++;
  return n;
}

/** The held steps from `step` on belong to nobody now: rests. */
function dropTail(part, step) {
  for (let s = step; s < part.length && part[s] === HOLD; s++) part[s] = 0;
}

/** A new note, one step long. Whatever was there is cut off where it begins. */
export function placeNote(part, step, row) {
  dropTail(part, step + 1);
  part[step] = row;
}

export function removeNote(part, head) {
  part[head] = 0;
  dropTail(part, head + 1);
}

/** A step longer or shorter. It writes over what is in the way. Returns true when the note changed. */
export function stretchNote(part, head, dir, steps) {
  const end = head + lengthAt(part, head, steps);
  if (dir > 0) {
    if (end >= steps) return false;
    dropTail(part, end + 1);
    part[end] = HOLD;
    return true;
  }
  if (end - head <= 1) return false;
  part[end - 1] = 0;
  dropTail(part, end);
  return true;
}

export const toggleDrum = (part, step, row) => { part[step] ^= 1 << (row - 1); };

/** The chain that plays: the empty places after the last part do not count. */
export function playedChain(voice) {
  let n = voice.chain.length;
  while (n > 0 && voice.chain[n - 1] < 0) n--;
  return voice.chain.slice(0, n);
}

/** True when a voice makes any sound in the song. */
export function sounds(tape, id, sticky = false) {
  const { steps } = playedMeter(tape, id, sticky);
  return playedChain(tape.voices[id]).some((p) => p >= 0 && tape.voices[id].parts[p].slice(0, steps).some((s) => s > 0));
}

const gcd = (a, b) => (b ? gcd(b, a % b) : a);

/**
 * How often every voice that sounds starts a bar at the same moment: `{ ticks, bars, voice }`, with the count in bars
 * of the first one. Null when they never part (one time signature) or there is nobody to meet. Four over thirteen
 * eighths is thirteen bars.
 */
export function meeting(tape, sticky = false) {
  const ids = VOICES.map((v) => v.id).filter((id) => sounds(tape, id, sticky));
  const bars = ids.map((id) => barTicks(playedMeter(tape, id, sticky)));
  if (new Set(bars).size < 2) return null;
  const ticks = bars.reduce((a, b) => (a * b) / gcd(a, b));
  return { ticks, bars: ticks / bars[0], voice: ids[0] };
}

// ---- a tape as a song -------------------------------------------------------------------------------------------

const ID_PREFIX = 'tape_';
export const tapeId = (n) => `${ID_PREFIX}${n}`;
export const isTapeId = (id) => String(id).startsWith(ID_PREFIX);

/** The song the Sequencer plays (docs/ARCHITECTURE.md section 7). Its own beat is the drums'. */
export function tapeSong(tape, n = 1, sticky = false) {
  const channels = {};
  const names = (chain) => chain.map((p) => (p < 0 ? null : PARTS[p]));
  for (const v of VOICES) {
    const chain = playedChain(tape.voices[v.id]);
    if (!chain.length) continue;
    const m = playedMeter(tape, v.id, sticky);
    const patterns = (token) => Object.fromEntries(Array.from(PARTS, (p, i) => [p, tape.voices[v.id].parts[i].slice(0, m.steps).map(token).join(' ')]));
    const { id, label, base, ...sound } = v;
    const free = { ...sound, chain: names(chain), bar: m.steps, every: m.every };
    if (id === 'drums') DRUMS.forEach((d, i) => { channels[`drums_${d.token}`] = { ...free, patterns: patterns((s) => (s & (1 << i) ? d.token : '.')) }; });
    else channels[id] = { ...free, patterns: patterns((s) => (s > 0 ? rowNote(tape, id, s) : s === HOLD ? '=' : '.')) };
  }
  if (!Object.keys(channels).length) channels.guitar = { wave: 'pulse', patterns: {} }; // a tape with nothing in it still runs
  const head = { id: tapeId(n), title: tape.title, loop: true, order: [{}], channels };
  // Thirteen counts in eighths, as every song in thirteen does; the rest count in quarters. A step is one tick either way.
  const m = playedMeter(tape, 'drums', sticky);
  if (m.id === '13/8') return { ...head, bpm: tape.bpm * 2, beatsPerBar: 13, stepsPerBeat: TICKS / 2, accents: [1, 4, 7, 10, 12] };
  if (/8$/.test(m.id)) return { ...head, bpm: tape.bpm * 2, beatsPerBar: barTicks(m) / (TICKS / 2), stepsPerBeat: TICKS / 2 };
  return { ...head, bpm: tape.bpm, beatsPerBar: barTicks(m) / TICKS, stepsPerBeat: TICKS };
}
