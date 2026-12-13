// Difficulty (Options, DIFFICULTY): how hard the enemies are. It scales two numbers and nothing else: every enemy's
// HP, and the damage an enemy's attack does to the band. XP, money, drops, scripted story damage, statuses, the
// timing window (TIMING is its own row) and every scripted beat stay the same on every setting.
// Pure module: no Phaser.

export const DIFFICULTIES = ['easy', 'normal', 'hard'];
export const DEFAULT_DIFFICULTY = 'normal';

/** Percentages. NORMAL is the game as tuned (docs/DESIGN.md, the chapter specs). */
export const DIFFICULTY = Object.freeze({
  easy: Object.freeze({ enemyHp: 70, enemyDmg: 70 }),
  normal: Object.freeze({ enemyHp: 100, enemyDmg: 100 }),
  hard: Object.freeze({ enemyHp: 125, enemyDmg: 120 }),
});

/** The table row for a setting; anything unknown reads as NORMAL. */
export function difficultyOf(id) {
  return DIFFICULTY[id] || DIFFICULTY[DEFAULT_DIFFICULTY];
}

/** An enemy's max HP on this setting: floored, never below 1. */
export function scaleEnemyHp(hp, id) {
  if (!hp) return hp;
  return Math.max(1, Math.floor((hp * difficultyOf(id).enemyHp) / 100));
}
