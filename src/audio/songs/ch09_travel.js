/**
 * ch09_travel: the Disc 2 travel music from the roof on. It is `ch08_travel` with Lucky's count in front of it. The four
 * sticks are played once, and the road starts on the next one.
 */
import travel from './ch08_travel.js';

export default {
  ...travel,
  id: 'ch09_travel',
  title: 'Shotgun (One, Two, Three, Four)',
  loopStart: 1,
  channels: {
    ...travel.channels,
    count: { wave: 'pulse', duty: 0.125, volume: 0.16, env: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.02 }, patterns: { C: 'D6! . . . D6! . . . D6! . . . D6! . . .' } },
  },
  order: [{ count: 'C' }, ...travel.order],
};
