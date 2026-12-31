// Phaser runs its tweens off the wall clock (Date.now) and its timers off the frame clock. When the machine's clock is
// set back (a time sync, a laptop waking up), every tween stands still until the clock has caught up with where it
// was: the band stops mid-step and a cutscene waits on them. Here the tweens carry on from the new time.
import Phaser from 'phaser';

/** @param {Phaser.Game} game */
export function guardTweenClock(game) {
  game.events.on(Phaser.Core.Events.PRE_STEP, () => {
    const now = Date.now();
    for (const scene of game.scene.scenes) {
      const tm = scene.sys.tweens;
      if (!tm || !(tm.prevTime > now)) continue;
      tm.startTime -= tm.prevTime - now;
      tm.prevTime = now;
    }
  });
}
