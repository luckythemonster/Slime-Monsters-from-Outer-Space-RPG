/**
 * Phoenix's four notes, on their own: A, E, D, B. There is a fifth one and nobody has it. Not a song. A channel any song
 * in 4/4 with four steps to the beat can carry (`channels: { four: FOUR_NOTES }`), a bar of `N1` and a bar of `N2` to a time around. List it in
 * the song's `thin` to switch it on and off with `audio.setMusicThin`.
 */
export const FOUR_NOTES = {
  wave: 'pulse', duty: 0.25, volume: 0.2,
  env: { attack: 0.004, decay: 0.5, sustain: 0.35, release: 0.5 },
  patterns: {
    N1: 'A3 = = = = = . . | E4 = = = = = . .',
    N2: 'D4 = = = = = . . | B3 = = = = = = .',
  },
};

/** What they are, for anything that plays one at a time (FOUR NOTES in a fight, the couch in CS7-11). In semitones from A3. */
export const FOUR_NOTES_STEPS = [0, 7, 5, 2];
export default FOUR_NOTES;
