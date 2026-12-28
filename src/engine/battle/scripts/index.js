// Scripted battles, one module per chapter (docs/ROADMAP.md, Foundations). Each module exports a table of
// factories keyed by encounter `script`; this index merges them. A key may exist in one chapter only: the
// merge throws on a duplicate, so a later chapter cannot silently replace an earlier chapter's battle.
// Chapter 1 keeps its ep0_ keys; from Chapter 2 on keys carry the chapter prefix (ch02_, ch03_, ...).
// Pure module: no Phaser.
import { CH01_SCRIPTS } from './ch01.js';
import { CH02_SCRIPTS } from './ch02.js';
import { CH03_SCRIPTS } from './ch03.js';
import { CH04_SCRIPTS } from './ch04.js';
import { CH05_SCRIPTS } from './ch05.js';
import { CH06_SCRIPTS } from './ch06.js';
import { CH07_SCRIPTS } from './ch07.js';
import { CH08_SCRIPTS } from './ch08.js';
import { CH09_SCRIPTS } from './ch09.js';

const CHAPTER_TABLES = [CH01_SCRIPTS, CH02_SCRIPTS, CH03_SCRIPTS, CH04_SCRIPTS, CH05_SCRIPTS, CH06_SCRIPTS, CH07_SCRIPTS, CH08_SCRIPTS, CH09_SCRIPTS];

function merge(tables) {
  const out = {};
  for (const table of tables) {
    for (const [key, factory] of Object.entries(table)) {
      if (key in out) throw new Error(`battle scripts: "${key}" is defined by two chapters`);
      out[key] = factory;
    }
  }
  return out;
}

export const BATTLE_SCRIPTS = merge(CHAPTER_TABLES);
export default BATTLE_SCRIPTS;
