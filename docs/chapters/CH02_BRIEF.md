# Chapter 2 brief: Gig in the Potato Belt

Everything story for Chapter 2 lives here: the beats, the build plan, the sidequests, the fourth-wall gags and any set piece that happens in this chapter. Characters, voice rules, the mirror table, running gags and Lucky's numbered decisions are in `docs/STORY_BIBLE.md`. Levels and gear are in `docs/PROGRESSION.md`.

The design spec, as built, is `docs/chapters/CH02_DESIGN.md`.

## Story

**Locations:** the apartment · the space-van (overworld vehicle) · the Potato Belt: trench, underground barn, loading dock. ~1.5 h.
**Party:** Lucky, Phoenix, +Diego, +Warner (temp).

**Beats**
0. *The morning after.* THE NEXT MORNING. "It's two in the afternoon." / "My brain thinks that's morning for a band." Lucky slept in the bin, and the bin is still magenta. Phoenix says, once, what it thinks of the line Lucky chose when Ryan quit. "...I know." The color goes down on its own. *(new)*
1. The tall stranger at the door with the cop's mohawk: "Man, I think this is yours? Also I play guitar. The vibes last night were heavy." *(new)* **Diego joins**, replacing Brian (Tweak 2). His portrait is cropped at the bridge of the nose: he is too tall for the box. "Can somebody fix his picture?" / "It's okay, man. I'm used to doorways." It is never fixed. *(new)*
2. A Duluth kid with a stick bag: "Is this the band from the... the wave? Sorry, I had midterms." *(new)* Warner — the signal worked, a year late. (Tweak 4.) "You cool with playing fast?" / "Sure. Yes. Until finals." He said "until." Everyone heard it. *(new)*
3. The van in space (Toon 2): "My brain thinks if I have to manually parallel park this thing in zero gravity, I am going to walk into the sun." Parking minigame. Before it, a toll plaza: six dollars at the staffed lane, or the lane that is one van wide, minus a mirror. "And don't clip the toll booth, I don't want to know who Bajonka stole this van from." If the band clips it and wins: "...I said DON'T clip it." / "My brain thinks I didn't." / "Then who did?" *(new)*
4. *The name.* Warner, carefully: "So, uh. Ryan—" Magenta. "We don't say his name." / "Cool. Cool cool cool." *(new)* Whatever Duluth is saying stays in Duluth; it surfaces in Chapter 8 and lands in Chapter 9. *(canon, Lucky: the lie moved out of this chapter)*
5. Landing SQUELCH. Humidity: Phoenix gains MELTING. "My brain thinks I am going to become a puddle. Put me in a Tupperware container." / "Hold it together, Phoenix. We load in, we play fast, we get paid."
6. The silo: khakis with clipboards: "Feds. 3 o'clock. They look like they're about to audit a mosh pit." / "Man, I do not have an interstellar visa." / "Diego. If you send a cop a 'positive vibration,' I will personally launch you into the sun."
7. "This one's called Monsters!" Warner counts it in: "One! Two! Three! Four!" It is the one count-in in the game that is not Lucky's. *(new)* Lucky's leg stretches across the stage to tweak a knob (Toon 2). "Command! Positive ID! It's the missing Vanguard biological asset! The pink slime!"
8. Boss. At the dock: "Hey... is that a dog?" Off-panel THUD.
9. The Promoter: "There is no door money. The gig was a stress test. And you passed." / "...sign section 4A..." Lucky slaps the clipboard into the mud: "I'm not joining your bureaucratic book club!" A sack of cosmic potatoes: "I'm taking these as payment!" The clipboard offers **[Slap it]** and **[Read it]**. [Read it] is gray: Lucky does not read clipboards. Chapter 7 pays it off. If Lucky pocketed the number from the stage: "We did 312." / "That's damage." / "It's a number." The number is the player's own. *(new)*
10. Orbit. Diego, eating a raw potato: "Honestly, guys? Great first gig. The energy was very grounding." Eviction warning: the phone reads FINAL NOTICE, and the landlord's autopay takes the band fund down to four dollars. *(new)*

**Boss — VANGUARD RIOT DRONES ×3, "The Riot Solo" (Toon 3).** Warner's crash flashes on a visible beat. Diego starts HIDING ("Whoa. Bad vibes. No visa."); Phoenix starts CONFUSED ("My brain thinks we missed a time signature change."); Lucky's GUITAR SWING only crits on the crash. Survive round one as guitar and drums, then rally the others by staying on the beat. The song does not stop between the set and the boss. A player who never finds the crash gets Phoenix back on round 5 and Diego on round 8, and can still lose.

**Optional: VALET.** *(canon, Lucky; wording is new)* The scarecrow post in the trench has a flyer on it: DRIVER WANTED. COMBINE, CLASS 9. MUST PARK. PAYS: STICKER. Tear a tab and Phoenix remembers the sun: "My brain thinks I said the sun. Out loud. You were there." A farmer at the south end: "You the driver? She's double-parked over the south field. I get docked at shift change." The combine is the size of a fortress, it hovers, and the gap is between two silos. It cannot be failed, and Bajonka can park it. Clean: "Huh." Bumped: "Those were already there.", which is Phoenix's own line from orbit. If the dog parked it, the farmer hands the sticker to the dog. The sticker: MY OTHER VAN IS A COMBINE. The second and last parking. See "Sidequests" below.

**Stinger:** "My brain thinks we need to start selling merch." A Sharpie'd potato in the cup holder: "We are all slime."

## Build plan

Shipped. Brief: `docs/chapters/CH02_BRIEF.md`. Spec, as built: `docs/chapters/CH02_DESIGN.md`. Fourth-wall gags
for the chapter (THE NEXT MORNING, Diego's cropped portrait, the win sting, the Toll Booth, the skip button,
nothing respawns, 312 (DAMAGE), the band broke up) are under "Fourth wall" below, and all eight are in.

- **Built here, used later:** the beat clock, the lamp and timed riffs; TIMING in Options; telegraphed locks;
  HIDING, CONFUSED and the rally; field statuses from the map; guests pinned to Lucky's level; a minigame scene
  (`ParkingScene`, with a `variant` for each vehicle); the title card and the phone insert; the deadline tag;
  PRACTICE and tier 1.
- **Optional:** VALET, the flyer on the scarecrow post. A combine, two silos, a sticker. See
  "Sidequests" below.
- **Tests:** `tests/chapter2.mjs`, `tests/chapter2_wrong.mjs`. Chapter 3 starts from
  `tests/fixtures/ch03_start.json`.

## The brief the spec was written from

Chapter 2 is shipped. This brief is what the spec was written from. What was built, including VALET and the BAJONKA plant, is `docs/chapters/CH02_DESIGN.md`.

What Chapter 2 has to be. The design spec (`docs/chapters/CH02_DESIGN.md`) is written from this, in the shape of
`docs/DESIGN.md`, and Lucky approves it before any code.

- **Story:** "Story", above. Ten beats, one boss, one stinger.
- **Source:** `docs/comic-outlines/Issue 1 page outline.txt`. Twenty-four pages. Lines quoted from it are
  verbatim in the game.
- **Length:** the bible says about 1.5 hours. The comic is a tight story: van, landing, barn, raid, getaway.
  Aim for 60 to 75 minutes and let the spec argue for more. Do not pad.

### What the chapter is for

Chapter 1 ended with a band of two, a stolen van and a tour tomorrow. Chapter 2 is the first tour date. The band
finds out it is good at one thing, playing through a raid, and gets paid in potatoes.

- The replacements arrive: **Diego** for Brian, **Warner** for Ryan. Warner is temporary and everyone can tell.
- The drummer who holds the beat while everything falls apart is the answer to the drummer who ran. The boss
  makes the player feel that: you can only hit hard when you are on Warner's beat.
- Lucky refuses a clipboard. That refusal is paid off in Chapter 7, when they read one.
- "Is that a dog?" happens for the first time. It is a gag here. It is the rescue in Chapter 9 and the plan in
  Chapter 11. Stage it the same way every time: the question, the lights go out, THUD in the dark.

### Where the player starts

The end of Chapter 1: Lucky and Phoenix at level 7, Bajonka attached as the save point, Van Keys, the Tour
Itinerary, the Tinny Ride Cymbal and the Pothole Invoice in the inventory, 80 in `vars.crowdBank`, and Lucky
locked magenta (`flags.luckyRageLocked`). That state is checked in as `tests/fixtures/ch02_start.json`, made
from a real playthrough; build and test from it.
Chapter 2 opens the next morning. Lucky's color is back to normal rules by the time Diego knocks; decide in the
spec where the lock lifts and say why.

Read once and never again: `vars.quitResponse`. Phoenix remembers whether Lucky raged, pleaded or joked at Ryan.
One line, three versions, all tagged *(new)*.

### Scenes

Scene ids are proposals. Lines in quotes are canon unless marked *(new)* in the bible.

| # | Scene | Where | What happens | Toon |
|---|---|---|---|---|
| 1 | The door | apartment (reuse) | Diego, very tall, with the cop's mohawk: "Man, I think this is yours? Also I play guitar. The vibes last night were heavy." Diego joins. | 0 |
| 2 | The other door | apartment | Warner, stick bag: "Is this the band from the... the wave? Sorry, I had midterms." The signal worked, a year late. Warner joins. | 0 |
| 3 | The van | the curb, then space | The first look at the van Bajonka stole. Rust, welded thrusters, duct tape on the mirror. Title card. | 2 |
| 4 | Driving | space lanes | Phoenix drives. "Take the next orbital exit, Phoenix. And don't clip the toll booth, I don't want to know who Bajonka stole this van from." Diego: "Man, the stars out here are heavy." | 1 |
| 5 | The name | the van | Warner starts to say Ryan's name. Lucky goes magenta: "We don't say his name." / "Cool. Cool cool cool." See bible beat 4. Nothing else about Ryan is said in this chapter. | 1 |
| 6 | Parking | zero gravity | "My brain thinks if I have to manually parallel park this thing in zero gravity, I am going to walk into the sun." A short parking minigame. No fail state that costs progress. | 2 |
| 7 | The Belt | atmosphere, the trench | Combine-harvesters like floating fortresses. Warner: "Wow. They really gentrified the farming sector. Real dystopian vibe." SQUELCH. "We're here. Please don't make me drive back." | 1 |
| 8 | Humidity | the trench | Phoenix gains MELTING. "My brain thinks I am going to become a puddle. Put me in a Tupperware container." / "Hold it together, Phoenix. We load in, we play fast, we get paid." | 2 |
| 9 | Load-in | the ramp, the barn | The crowd: farm laborers with crude cybernetic limbs. Diego: "Right on. Good vibes tonight, brothers." / "I am going to bite someone." Bajonka carries a snare on her head. | 1 |
| 10 | The khakis | the barn | "Feds. 3 o'clock. They look like they're about to audit a mosh pit." / "Man, I do not have an interstellar visa." / "Diego. If you send a cop a 'positive vibration,' I will personally launch you into the sun." | 2 |
| 11 | The set | pallet stage | "We are the Slime Monsters From Outer Space! This one's called Monsters!" Warner counts it in. The pit opens. Lucky's leg stretches across the stage to tweak a knob. | 2 |
| 12 | Positive ID | the pit | "Command! Positive ID! It's the missing Vanguard biological asset! The pink slime!" / "Sector 4 underground! Execute breach! EXECUTE BREACH!" | 1 |
| 13 | **Boss** | pallet stage | The roof detonates inward. Three Riot Drones. See below. | 3 |
| 14 | The dock | loading dock | Silent. A guard: "Hey... is that a dog?" The lights go out. THUD. In the dark, Bajonka loads a bass cabinet with her teeth. | 1 |
| 15 | Door money | loading dock | The Promoter: "There is no door money. The gig was a stress test. And you passed." The clipboard, section 4A. Lucky slaps it into the mud: "I'm not joining your bureaucratic book club!" The sack: "I'm taking these as payment!" | 1 |
| 16 | Orbit | the van | Diego eats a raw potato: "Honestly, guys? Great first gig. The energy was very grounding." The eviction warning. "My brain thinks we need to start selling merch." | 2 |
| 17 | Stinger | the cup holder | A potato with Sharpie on it: "We are all slime." | 0 |

Walkable space between scenes 8 and 11 is where the chapter gets its length: the trench, the ramp, the barn
floor before the set. Fill it the way Chapter 1 filled Cedar Avenue: every tile has a joke, a handful of fights
that stay dead, one optional mini-boss.

### The boss: Vanguard Riot Drones, "The Riot Solo"

The one rule: **Lucky only hits hard on Warner's crash.**

- The song is `band_monsters`, the band's own song, already in `src/audio/songs/`. It is not used anywhere in
  Chapter 1. This is its first appearance and it should be.
- **Round one.** Diego is HIDING ("Whoa. Bad vibes. No visa."), behind the bass cabinet, no turn, cannot be
  targeted. Phoenix is CONFUSED ("My brain thinks we missed a time signature change."), hands hovering, no
  useful turn. Warner does not stop. It is guitar and drums against three drones.
- **The beat.** Warner's crash flashes on a visible beat. Lucky's GUITAR SWING, the guitar body swung like a
  bat, lands as a crit only when confirmed on the crash. Off the beat it is an ordinary hit.
- **The rally.** Staying on the beat brings the others back. Phoenix first, then Diego. Diego's line from behind
  the amp is canon: "That was actually a really nice phrasing, man."
- **Drones.** Three armored spheres. A targeting laser telegraphs the next stun-blast. ZAP.
- **Cannot flee. Can be lost.** Autosave before it, like every scripted battle.
- **After.** "Show's over! Load out!"

Decide in the spec: Warner's control. Proposal: the player controls him in ordinary fights and he is AUTO in
this one, because the point of the fight is that he does not need telling.

### New things to build

Each is on the roadmap's systems table. Build them to be used again.

1. **Chapter start.** CONTINUE on an end-of-Chapter-1 save already runs `ch02_start`. Today that script is a
   chapter card and TO BE CONTINUED. Replace its body with scene 1 and set `state.chapter` to 2 there.
2. **Beat-timed input in battle.** A visible beat driven by the sequencer (the cosmetic beat lamp and
   `onBeat` already exist), a timing window, and a result the battle model can read. It must be deterministic
   under test: give the debug API a way to force on-beat or off-beat, the way `chooseIndex` forces a choice.
   Add an assist setting now (a wide window or auto-timing). Every later rhythm system inherits it.
3. **The van.** Travel from orbit to the Belt. Cheapest version that works: an ordinary map with the van as the
   player's sheet. It comes back in Chapters 3 to 5 and dies in Chapter 6.
4. **The parking minigame.** A bespoke scene like `FreefallScene`. Short. Skippable after a few tries.
5. **Statuses.** HIDING, CONFUSED, MELTING, and the drones' stun. MELTING is a field status from the map.
   Proposal: a Tupperware item cures it.
6. **A four-person party the player controls.** Chapter 1 had Brian as a liability and Ryan on AUTO. This is the
   first real party of four. Check the menus, the turn strip and the battle layout with four live commands.
7. **The crowd bank.** The set before the raid adds to `vars.crowdBank` (see the roadmap).
8. **The eviction warning.** One screen on Phoenix's phone. The clock goes live in Chapter 3.

### New content

- **Party:** Diego (guitar, red Strat, HIGH) and Warner (drums). Field sheets, battle sheets, portraits, riffs.
  Diego already stands in Palmer's as `stranger_tall`; match him. Warner is in the build too: he fronts Rat
  Fight, the opener at Palmer's, and stands in the rubble with his sticks (`warner`, idle frames only). Match
  him and add his walk frames. His door line has to work for someone who was in the room last night.
  Diego's TALK command does not exist yet. It unlocks in Chapter 3. Do not give it to him early.
- **NPCs:** the cyborg farmers (three or four builds), two khaki agents, the dock guard, the Promoter (trench
  coat, neon-blue cigarette), an opening band.
- **Enemies:** the Riot Drone, and four to six ordinary encounters for the trench and the ramp. Rule: **no
  potato enemies.** The potatoes are people in Chapter 3. The player should not have been hitting them.
- **Optional mini-boss, proposal:** THE TOLL BOOTH. Lucky says not to clip it. Clip it.
- **Maps:** the curb, space lanes, the trench, the ramp, the barn (pit and pallet stage), the loading dock, the
  van interior. The barn needs a roof-gone state, like `palmers_rubble`.
- **Key items:** RAW COSMIC POTATOES (the sack; it is the merch in Chapter 3). The eviction warning.
- **Music:** `band_monsters` for the boss. `band_spud_nothin` exists and belongs somewhere in a chapter called
  the Potato Belt. New: a driving-through-space theme, the Belt, the barn before the set, broke in orbit.

### What must be true when it is done

- A player can go from CONTINUE on a Chapter 1 save to the stinger without a console error.
- `tests/chapter2.mjs` plays it honestly. `tests/chapter2_wrong.mjs` takes every branch: off the beat for the
  whole boss, the boss lost and retried, every NPC talked to, every map edge, the minigame failed.
- `tests/battle.test.mjs` covers the Riot Solo with a seeded RNG: on-beat crits, off-beat does not, the rally
  order, the loss.
- Every Chapter 1 test still passes. An end-of-Chapter-1 save made before this work still loads.
- The chapter ends broke. The money counter at the stinger is lower than the player hoped.
- Nothing in the chapter mentions the jar, names anyone from Lucky's old band, or gives Ryan a line.
- `docs/ROADMAP.md`'s carry-over ledger has a row for everything this chapter writes that Chapter 3 reads:
  the potatoes, the eviction warning, `vars.crowdBank`, Warner still in the party.

### Cut order, if it runs long

1. The Toll Booth.
2. The opening band's set.
3. Ordinary encounters down to three.
4. The parking minigame becomes a cutscene with the line.

Never cut: both doors, "We don't say his name", MELTING and the Tupperware line, the leg, the beat rule,
"is that a dog?", the clipboard slap, the sack, the potato in the cup holder.

## Sidequests

| Ch | Sidequest | What you do | Pays |
|---|---|---|---|
| 2 | VALET | DRIVER WANTED. Phoenix parks a combine the size of a fortress. Built. See "In the shipped chapters". *(canon, Lucky)* | a sticker |

**LINER NOTES.** This chapter's BASS: DALE NIXON credit, proposed: the Potato Belt flatbed's stage plot, taped down: BASS (D. NIXON), a space nobody stands in. The thread is in the bible, "Sidequests".

### VALET (built)

*(canon, Lucky: it is in. The wording is proposal.)* Built and optional. It moves no fight, price or level, and a
save made before it still loads.

The second and last parking: the van, then a combine. The spec is in
`docs/chapters/CH02_DESIGN.md`, in the trench's map, CS2-11 and section 5.

- **The flyer.** On the scarecrow post in `ch02_trench` (24,6). "A scarecrow post with no scarecrow. The post has
  a flyer on it. That is not better." / "DRIVER WANTED. COMBINE, CLASS 9. MUST PARK. PAYS: STICKER." *(new)*
  [Tear a tab] / [Leave it]. Tear: `set flags.ch02_valetTaken`. Phoenix: "My brain thinks I said the sun. Out
  loud. You were there." *(new)* With a tab gone the flyer reads "ASK AT THE SOUTH END." and "(One tab is gone.)"
  With the job done it is stamped POSITION FILLED. *(new)*
- **The farmer.** One NPC at the south end of the trench (10,19), on the `npc_farmer_tiller_b` sheet, shown from
  `flags.ch02_valetTaken` on. "You the driver? She's double-parked over the south field. I get docked at shift
  change." *(new)* [Park it] / [Not yet]. He stays after the job: "Shift change. Nobody got docked. First time
  this season." *(new)*
- **The scene.** `{"scene": "parking", "variant": "combine"}`. The same `ParkingScene` and the same rules: no
  timer, no damage, no fail state. The vehicle is a combine, 64x32, over a field. The gap is 72 px, between two
  silos, and it opens upward. It hovers, so it drifts exactly like the van did in orbit, and it is twice as long.
  Bumps count in `vars.valetTries`. After three: "Let Bajonka park it? [Yes] / [No]", and [Yes] sets
  `flags.bajonkaValet`. Lucky's "Parking gets a skip button?" is said once a game, so a band that already heard
  it in orbit does not hear it again.
- **After.** Clean on the first try: the farmer, "Huh." *(new)* After bumps: "Those were already there." It is
  Phoenix's own line from orbit. If Phoenix said it there, Phoenix gets a "!" and says nothing. *(new)* Bajonka
  parked it: "The farmer looks at the combine. He looks at the dog. He hands the sticker to the dog." *(new)*
- **The sticker.** `my_other_van_sticker` in `src/data/equipment.json`: "MY OTHER VAN IS A COMBINE", slot
  `sticker`, `bonus` DEF +2. "A bumper sticker. The van did not earn it." *(new)*
- **Window.** From the first step into the trench until the band takes the stage. After the breach the trench is
  not reachable and the job is gone.
- **Writes** `flags.ch02_valetTaken`, `flags.ch02_valetDone`, `flags.bajonkaValet`, `vars.valetTries`. The van's
  own record (`flags.parked`, `flags.bajonkaParked`, `vars.parkTries`) is not touched. **Read by** Chapter 2's belt
  lines only. Chapter 9 does not read it, since VALIDATION is cut.
- **Art.** `obj_combine` (64x32, top-down, two frames) and `obj_silo` (48x48). No new NPC sheet.
- **Budget.** No XP and no money, so Chapter 2's level table does not move.
- **Tests.** `tests/chapter2_wrong.mjs`, section D2: the post left and torn, the farmer refused, the combine
  parked clean, with bumps, and by Bajonka, then played badly twice for the skip line. `__slime.parking` resolves
  the variant the way it resolves the van. The honest playthrough walks past the post.
- **Cut order.** First in Chapter 2's list, ahead of the Toll Booth.

## Fourth wall

- **THE NEXT MORNING.** Lucky: "It's two in the afternoon." Phoenix: "My brain thinks that's morning for a band."
- **Diego's portrait.** The first time the party menu shows four, Diego's head is cropped by the frame. Lucky: "Can somebody fix his picture?" Diego: "It's okay, man. I'm used to doorways." It is never fixed.
- **The win sting.** First fight with four. The sting plays (D, E, A: four, five, one, in 4/4). Lucky: "Four, five, one. Every time we win." Diego: "It's a happy progression, man." Lucky: "In four-four."
- **The Toll Booth.** The brief says Lucky says not to clip it, so clip it. If the player does: Lucky: "I said don't clip it." Phoenix: "My brain thinks I didn't." Lucky: "Then who did?" Nobody answers. Lucky does not look at the camera. This is rule 1's closest call in Disc 1, on purpose.
- **Parking.** After the third failed attempt the SKIP prompt appears. Lucky: "Parking gets a skip button?" It is said once a game (`flags.parkSkipSeen`): a band that heard it in orbit does not hear it again at the combine, or at the golem in Chapter 9.
- **Nothing respawns.** The first time the band walks back through a map it cleared (the trench, if the player goes back to the van before the set), every fight is still gone. Lucky: "Nothing comes back here." Diego: "That's beautiful, man." Lucky: "It's not." It comes after "We don't say his name," and it is the one gag that is quietly about him. Nobody says so.
- **It's a number.** *(canon, Lucky: the thread; the lines are proposal)* Toon 2 makes SFX into objects, and damage numbers count. After the Riot Solo, Lucky's best GUITAR SWING crit is lying on the pallet stage and Lucky pockets it. At the dock, after "There is no door money": Lucky holds it out. "We did 312." The Promoter: "That's damage." Lucky: "It's a number." He moves on to section 4A. Key item: **312 (DAMAGE)**, named for the player's real best crit, so 312 here stands for whatever the player's number was. Description: "It's a number."
- **The band broke up.** The shipped game-over screen already reads "The band broke up." The first line Lucky says after loading a save that followed a game over: "We did not break up." Each later one cycles: "That was a hiatus." / "Creative differences. Resolved." / "Reunion tour." / "Farewell show. Fifth one." On the second game over only, the jingle registers (it is the dental plan in minor): Lucky: "Was that my dad's song?" Phoenix: "My brain thinks it was in minor." Lucky: "He'd love that."
