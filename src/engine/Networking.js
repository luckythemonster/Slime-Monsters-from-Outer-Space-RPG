// The pitch's rules (docs/chapters/CH03_DESIGN.md "Networking"), pure so the node tests can read them. The scene is
// src/scenes/NetworkingScene.js. It is TALK with the sign flipped: the Tuber needed to be heard, and this man needs to
// hear himself, so the honest answer is the winning move.

export const ROI_START = 20;
export const ROI_FULL = 100;
export const MAX_EXCHANGES = 10;
export const JARGON_COST = 10;
export const SILENCE_GAIN = 5;
/** Sincere: 18 to 25, the same on every run (a fixed table walked by the exchange number). */
export function sincereGain(exchange) { return 18 + ((exchange * 5 + 3) % 8); }

/** Six prompts, in order, then around again. All (new). */
export const PROMPTS = [
  { says: "What's your burn rate?", sincere: 'I try not to burn anything, man.', jargon: "We're, like, pre-burn." },
  { says: "Who's your target demographic?", sincere: 'Potatoes, mostly.', jargon: 'Tubers in the root space.' },
  { says: "What's the moat?", sincere: "I don't think they should have a moat, man. They're lonely enough.", jargon: 'Proprietary dirt.' },
  { says: 'How does it scale?', sincere: 'One potato at a time. You have to listen to each one.', jargon: 'Horizontally. Like a field.' },
  { says: "What's the exit strategy?", sincere: 'Nobody should have to exit, man.', jargon: 'We exit through the gift shop.' },
  { says: 'Where is this in five years?', sincere: 'In the ground. Happy.', jargon: 'On every plate in the sector.' },
];

/** His answers to sincerity climb; the last one holds. */
export const SINCERE_REACTIONS = ['Wow.', "That's a thesis.", "I'm getting chills. Is that the drink?", 'Stop. I need to call my guy.'];
export const JARGON_REACTION = 'You sound like my last three co-founders.';
export const SILENCE_REACTION = "He's holding. I respect a hold.";
export const MERCY_LINE = 'He talks himself into it.';

/**
 * One exchange on the bar: where it goes for a reply of `kind` ('sincere' | 'jargon' | 'silence') on exchange `n`.
 * @returns {number} the new ROI, 0 to 100
 */
export function pitchStep(roi, kind, n) {
  if (kind === 'sincere') return Math.min(ROI_FULL, roi + sincereGain(n));
  if (kind === 'jargon') return Math.max(0, roi - JARGON_COST);
  return Math.min(ROI_FULL, roi + SILENCE_GAIN);
}

/** His answer to a reply; `sincereSoFar` counts the sincere replies before this one. */
export function pitchReaction(kind, sincereSoFar) {
  if (kind === 'sincere') return SINCERE_REACTIONS[Math.min(sincereSoFar, SINCERE_REACTIONS.length - 1)];
  return kind === 'jargon' ? JARGON_REACTION : SILENCE_REACTION;
}

/** The three replies to prompt `n` in list order: the sincere one swaps with the jargon every other prompt; "..." is last. */
export function pitchReplies(n) {
  const p = PROMPTS[n % PROMPTS.length];
  const sincere = { kind: 'sincere', label: p.sincere };
  const jargon = { kind: 'jargon', label: p.jargon };
  const silence = { kind: 'silence', label: '...' };
  return n % 2 === 0 ? [sincere, jargon, silence] : [jargon, sincere, silence];
}
