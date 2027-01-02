# Slime Monsters from Outer Space: the RPG

You are building a 12-chapter SNES-style JRPG with Lucky. Chapters 1 to 9 are shipped on `main`: all of Disc 1, and the first
three chapters of Disc 2. The job now is the rest of the game, one chapter at a time. Lucky calls you Clode.

## Read these first, in this order

1. `docs/ROADMAP.md`: the plan for the whole game, the build order, and what is next.
2. `docs/STORY_BIBLE.md`: the authority on story for the whole game. Every character, the voice rules, the rules
   for sidequests and the fourth wall, Lucky's decisions and the open questions.
3. `docs/ARCHITECTURE.md`: how the engine is wired. Data formats, script commands, the battle contract.
4. `docs/DESIGN.md`: the Chapter 1 design spec. It is the model for every later chapter's spec.
5. The brief for the chapter you are on, `docs/chapters/CHxx_BRIEF.md`. It holds everything story for that
   chapter: the beats, the build plan, the sidequests, the fourth-wall gags and any set piece in it (the
   poopoopeepee man in 4 and 10, the rescue in 9, the rider in 10, MIC CHECK in 11, the endings in 12). The
   briefs are part of the bible.

Then, as needed: `docs/PROGRESSION.md` (levels, skill trees and equipment for the whole game),
`docs/comic-outlines/` (the source comics), `docs/PHASER_API_DIGEST.md` (Phaser 4 signatures).

## Commands

```
npm install
npm run dev                 # play at http://localhost:5173 (?fast=1 skips fades, ?debug=1 adds the debug menu on ` or F9)
npm test                    # everything; more than an hour
npm test -- --chapter 2     # the fast tests, the build, and one chapter's suites
node tests/data.test.mjs    # fast: every id in every data file resolves
node tests/battle.test.mjs  # fast: the battle model and every scripted battle
node tests/field.test.mjs   # fast: the room's word, the deadline clock and the TABS page
node tests/chapters.mjs     # browser: every chapter leads into the next one, no title screen between
node tests/gear.mjs         # browser: equipment drawn on the map and battle sprites
node tests/amps.mjs         # browser: every amp on the ground can be left, taken, plugged in and seen (PROGRESSION.md "Amps")
node tests/debug.mjs        # browser: the debug menu (ARCHITECTURE.md section 9.1)
node tests/menus.mjs        # browser: the pause and debug menus keep their place
node tests/menufit.mjs      # browser: every menu fits on the screen, on a save that holds everything
node tests/fourtrack.mjs    # browser: the song maker on the title menu (ARCHITECTURE.md section 7)
node tests/battlefx.mjs     # browser: every battle animation plays and cleans up (ARCHITECTURE.md section 8.7)
node tests/chapter2.mjs     # browser: one chapter's honest playthrough (chapter2_wrong.mjs is its twin)
node tests/chapter9_city.mjs # browser: Planet California's lower level, its shops, its five sidequests and its punks
node tests/secrets.mjs      # browser: the manual's secrets (secrets_wrong.mjs is its twin; docs/MANUAL_SECRETS_DESIGN.md)
python3 tools/gen_assets.py --check       # validate the ASCII art
python3 tools/regen_assets.py .           # regenerate art, keep only PNGs whose pixels changed
```

The browser tests need Playwright and Chrome. A single suite reuses the last build with
`EXPLORE_KEEP_DIST=1 node tests/<suite>.mjs`; run `node tests/smoke.mjs` first to rebuild.

## How the game is made

- Phaser 4 (not 3), Vite, plain ES modules, no TypeScript. 256x224, integer pixels only.
- Everything is generated from text in this repo. Art is ASCII pixel maps in `tools/sprites/`, `tools/tiles/`
  and `tools/ui/`. Music is synthesized from `src/audio/songs/`. No third-party assets, ever.
- Content is data: maps, cutscene scripts, NPCs, enemies, riffs and items are JSON under `src/data/`. Scripted
  battle logic is code in `src/engine/battle/scripts/`, one module per chapter.
- Sprites use the shared 32-color palette in `tools/palettes.md`, 16 colors or fewer per sheet.
- Equipment shows on the sprite. A piece Lucky or Phoenix can put on gets a gear layer, `<sheet>__<item id>`
  under `tools/sprites/` (`docs/ARCHITECTURE.md` section 3.1), or a line in `tests/data.test.mjs` saying why not.
- Generated PNGs are committed. The generator's compression differs by machine, so always regenerate with
  `tools/regen_assets.py`. A commit should only carry PNGs whose pixels changed.
- Zero console errors is a hard requirement.

## Working with Lucky

- Lucky uses they/them. So does Lucky the character, and so does Phoenix.
- Write to Lucky in short declarative sentences. Never use em-dashes in anything you write to them.
- Lucky trusts you with interpretive latitude. Make the call, then say which call you made. Ask first only when
  a choice cannot be undone and could reasonably go either way.
- The bible has open questions, each with a Default. Use the Default unless Lucky has answered. List the
  defaults you used in the pull request.
- Keep update logs out of final documents. The bible, the design specs and the briefs describe the game as it
  is. What changed and when goes in commit messages and pull request descriptions.
- When a build changes the story, change the bible in the same pull request. The bible never lags the game.

## The loop for every chapter

1. **Spec.** Turn the chapter's brief into `docs/chapters/CHxx_DESIGN.md`, in the shape of `docs/DESIGN.md`:
   scene flow, maps, cutscenes line by line, battles with numbers, items, assets, engine extensions, risks and
   cuts. Open a pull request with only the spec. Stop for Lucky.
2. **Build.** After Lucky approves, build in slices that each end green: engine extensions, then maps and
   cutscenes, then battles, then art and music, then the playthrough tests.
3. **Prove.** Every chapter ships with an honest playthrough test and a wrong-path twin, like
   `tests/chapter2.mjs` and `tests/chapter2_wrong.mjs`, on the shared driver in `tests/lib/harness.mjs`. All
   earlier chapters' tests stay green.
4. **Hand over.** One pull request per slice or per chapter. The description says what a player now sees, the
   calls you made, the defaults you used, and what you verified.

Do not start chapter N+1 before chapter N is merged. Saves carry forward.

## Canon that never breaks

These are Lucky's decisions. They hold in dialogue, narration, item text, menus and art.

- **Brian is a brain in a jar and nobody mentions it.** No character says so. The word never appears. He never
  learns. It is never explained. His portrait is a normal guy; his sprite is the jar.
- **Bajonka never speaks as a dog and is never explained.** She speaks only as a human, for one night, in
  Chapter 10. She is seen at work in the kitchen in Chapter 4, where the player is her, and in two scenes in
  Chapter 5, the Cold War and Pete's window (`ch05_cold_war`, `ch05_blind_spot`). Those are Lucky's exceptions. She
  does not speak there either. Everywhere else she can do regular dog stuff on screen (chew a bone, look away), and
  anything a dog would not do happens in a `blackout`.
- **Ryan never comes back.** After Chapter 1 he has no lines and one caption, from behind a fence.
- **The old band has no names.** A returning bandmate was cut from the game. Do not write one, name one, or
  add a second band on Planet California. `docs/design-proposals/` still names him in old text. That text is
  not canon.
- **Lucky's Mom is never on screen.** Dad is human. Lucky is half human.
- **Lucky has three eyes.** Every drawing of Lucky shows all three: sprites, portraits, icons, anything new.
  What Lucky wears over them has a lens for each. The Spiky Slime Sunglasses have three.
- **No real people.** No real musician, politician or public figure appears as a character or gets invented
  dialogue. The game uses original stand-ins, already written in the bible. Do not add a likeness that points
  at a real person. Names follow the rule at the end of this item.
  One exception, and it is Lucky's: the poopoopeepee man's list (Chapter 4) says the names of real singers out
  loud. They are names he says. None of them appears, none gets a line, and his own sprite is an original
  design. Use the list as the bible has it and do not add to it.
  A second exception, also Lucky's: Dale Nixon (LINER NOTES, every chapter) is a real band's bass pseudonym, used
  as a nod. In this game he is Greg, an original character. Nothing says who used the name in the real world.
  Phoenix's GREGGIN' (Chapter 12) is the same nod, and the same exception.
  A third exception, also Lucky's: W. O. WILLIAMS, one line in David's board log at the VFW (Chapter 8), an
  homage. It is written, never said, and nothing ties it to Sledge, who is an original character.
  A fourth exception, also Lucky's: Mike IX of Eyehategod, the ninth Mike. He is named and never drawn: a voice
  behind a door or in the dark, with no sprite and no portrait.
  A fifth exception, also Lucky's: Anna Joy (NIGHT SCHOOL, Chapter 9), a punk rock witch from the Gilman coven. She is based on a
  professor of Lucky's and keeps her own name. Her sprite is an original design and her lines are new. Johnny Bob, by the fountain
  in the same chapter, is a sleeve name like Dale Nixon: an original character, and nothing says who used the name.
  **A name is not a picture.** This is Lucky's amendment. A real musician's name can be said or written as a
  reference. No on-screen depiction of a real musician ever goes with their real name: no sprite, portrait or
  stand-in carries one, and nothing on screen says who a stand-in stands for. The exceptions above stand
  as written. A name that is in the comics, or that Lucky gave, goes in as written. A name you add is a call,
  and you list it in the pull request. A real person who is not a musician still needs Lucky's word.
  Two names from the comics are in Chapter 3. Joni Mitchell is in Shannon's heckle in the Dome, said once, and
  Shannon's shirt is never legible and never shows a face. Steve Jobs is what Lucky calls Diego at the gala,
  said once. He is not a musician, so that one is Lucky's exception. Nobody by that name appears.
- **Original designs only.** The Soy Boys are types, not copies of anyone else's characters. The same goes for
  every sprite.
- **Lines from the comics are verbatim.** A line the bible quotes without a *(new)* tag comes from
  `docs/comic-outlines/` and is not reworded. Lines tagged *(new)* or "proposal" can be improved.
- **Every chapter ends broke.**
- **The wedding ceremony does not ship unread.** The Chapter 10 ceremony needs a read from someone who grew up
  with Thai weddings before it is built. Say so again when you reach it.

## Known rough edges

- `tests/chapter1_wrong.mjs` section S10 used to fail now and then (a null scene, an "unreachable" NPC, a Game
  Over at the pawn door). The cause was the hub's roaming enemies catching the player mid-sweep. The sweep now
  parks every enemy it skips. If S10 fails again it is something new: the error names the scene it lost the map to.
- `tests/content_c.mjs` plays the AUDITION by confirm-spam with an unseeded RNG. It lost the fight once in a full
  run (a game over while waiting for the contract), then passed twice. If it recurs, seed the battle or raise
  the test party's level. Do not delete the check.
- `tests/chapter1_wrong.mjs` section S7 used to fail now and then on "the Chorus: BAIL grayed" with an empty battle log. The band
  walked in at 1 HP and could be wiped before anyone got a turn. It now walks in at full HP and drops to 1 HP at the first command
  window. If it fails again it is something new. Do not delete the check. The same section could also miss
  its one tap onto the stage before THE SET. It now taps until the step is taken.
- `tests/chapter2_wrong.mjs` section E used to time out now and then on "game over → TRY AGAIN → the breach
  → the boss again → load out". When the off-the-crash Riot Solo is won, the section sets up a 1 HP band and loses
  the boss on purpose, and the breach checkpoint kept that 1 HP for the unseeded retry. The band now rests in that checkpoint
  before TRY AGAIN. If the section times out again it is something new. Do not delete the check.
- `tests/chapter2.mjs` hit a game over once in "Bajonka on the landing: step", then passed on the rerun. The
  trench fights had left Diego and Warner down, and the duster caught the band on the ramp before it reached the
  save point. The fights use an unseeded RNG. If it recurs, seed the trench fights or have the test heal before
  the ramp. Do not delete the check.
- The driver in `tests/lib/harness.mjs` presses confirm on a title card only once the card can be skipped. It used to press
  blind and now and then ate the first line after the card (`tests/chapter3.mjs`, "the parenthetical is a threat"). If a
  first line goes missing again it is something new.
- `tests/chapter3.mjs` lost the Dome once ("game over: the main course -> the inner truth -> the Dome..."), then
  passed on the rerun. The boss fight uses an unseeded RNG, and the machine was running four suites at once. If it
  recurs, seed the fight. Do not delete the check.
- `tests/chapter4.mjs` lost the second scooter fight once ("game over: fight scooter_b2"), then passed on the rerun. The
  fight uses an unseeded RNG. If it recurs, seed the fight or heal before it. Do not delete the check. The hype fight
  did the same once ("game over: fight hype: blocked"), with three suites running at once.
- `tests/chapter6_wrong.mjs` section B failed once on "Diego said it, and he cannot hear anybody", then passed on the rerun.
  Diego can only shout from round 4, and the chord's hits use an unseeded RNG. The likely cause is that he went down before
  that turn. If it recurs, seed the duel. Do not delete the check.
- `tests/chapter5.mjs` lost the Boiler once ("game over: DO NOT: after"), then passed on the rerun. The fight uses an
  unseeded RNG, and three suites were running. If it recurs, seed the fight or heal before the door. Do not delete the check.
- `tests/chapter4_wrong.mjs` section G timed out once on "G the set, gassed", with the band standing idle at the tailgate:
  the press at the tailgate did not start the set. Three suites were running. It passed twice alone (`CH4W_ONLY=G`). If it
  recurs, wait for the tailgate's choice before pressing. Do not delete the check.
- `tests/menus.mjs` section K threw once on the merch table's menu, then passed on the rerun. Three suites were running. If it
  recurs, wait for the table's choice before pressing. Do not delete the check.
- `tests/chapter5_engine.mjs` section F lost the Audit once ("F won: 150 XP each, no money"), then passed on the rerun. The
  card hand uses an unseeded RNG, and three suites were running. If it recurs, seed the hand. Do not delete the check.
- `tests/chapter4.mjs` missed both of its title cards once ("the card, then TWENTY-NINE DAYS LATER"), then passed on the rerun.
  It did it again with three running. The driver polls for a card and a slow machine can miss it. Run at most three suites at once.
- `tests/chapter3_wrong.mjs` section W missed "BAJONKA is gray in it" once, then passed on the rerun (`CH3W_ONLY=W`). The section bails at
  the first window with an unseeded RNG, and the band can be out the door before Lucky has one. If it recurs, have only Lucky bail. Do not
  delete the check.
- `tests/chapter5_engine.mjs` section F missed "confirm picks a card up" twice with three suites running (the press right after the screenshot was
  dropped), then passed alone and in a full run. If it recurs, press until a card is picked. Do not delete the check.
- `tests/chapter1_wrong.mjs` section S7 timed out once on "THE SET lost" with three suites running, the band idle beside the stage, then passed alone
  (`WRONG_ONLY="S7 scripted battles"`). If it recurs, tap more than five times. Do not delete the check.
- `tests/chapter6_wrong.mjs` section C used to miss "everybody went down and nobody lost" now and then: whether the whole band is down at the same
  moment hung on an unseeded RNG. The duel is seeded now. If it fails again it is something new. Do not delete the check.
- `tests/chapter4_wrong.mjs` section K used to time out now and then on "K then on the lurch, to the thumb", the band home that night and a script still
  running. Section J ends on a game over, and K loaded its save while the line after it ("We did not break up.") was still up. The old run went on in the
  new one, so the boss's opening script ran twice and the second copy waited for ever. A run that has been replaced stops now (`ExploreScene.create`,
  and "a load over that line enters the new map once" in `tests/explore.mjs`). If it times out again it is something new. Do not delete the check.
- A driver timeout prints `at`: the script, the index and the command the runner was on. Start there.
- `tests/chapter7.mjs` hit a game over once in "to the suit: step", in a field fight with an unseeded RNG and three suites running. If it
  recurs, seed the fights or heal before the walk. Do not delete the check.
- `tests/chapter7_wrong.mjs` section B lost its fight once ("game over: B the neck") with three suites running, then passed twice alone (`CH7W_ONLY=B`).
  One person fights it with one sentence and an unseeded RNG. If it recurs, seed the fight. Do not delete the check.
