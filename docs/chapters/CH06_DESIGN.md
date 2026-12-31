# Chapter 6 Design: Planets Collide

The build document for Chapter 6, the last chapter of Disc 1. It is written from `docs/chapters/CH06_BRIEF.md`, the
bible, the comic (`docs/comic-outlines/Planets Collide Plot.txt`) and `docs/PROGRESSION.md`, in the shape of
`docs/DESIGN.md` and `docs/chapters/CH05_DESIGN.md`. Where this document and `docs/ARCHITECTURE.md` disagree,
ARCHITECTURE wins on how it is wired and this document wins on what the chapter is. Everything the chapter needs that
the engine does not have is listed once, under **Engine extensions required**, with a fallback.

Target: 45 to 60 minutes from CONTINUE on an end-of-Chapter-5 save to END OF DISC 1. Estimated 43 minutes on the
critical path and 54 with everything optional. It is the shortest chapter in the game and it is built in one pull
request.

Lines in quotes are verbatim from the comic unless tagged *(new)*. Lines tagged *(new, brief)* are the brief's own
lines. Everything tagged *(new)* can be improved. NEXT hints, choice labels, item text, notices, enemy lines and system
text are new whether or not they carry the tag.

## Pillars

1. **Every input works and nothing matters.** The Sludge Duel is a real fight with real numbers. The player can play it
   well. The planet comes anyway.
2. **The game never lies with a number.** Every figure on screen is the figure. The only lies in the chapter are a
   label that is true (GRAVITY) and a card that is false (PLEASE TURN THE CARTRIDGE OVER).
3. **The low end is the clock.** Somebody is tuning, very slowly, and it leans the building and slides the furniture.
   The player learns it in the apartment, uses it on the stairs and meets him on the roof. Then he plays one chord, and
   it is still ringing when the picture goes.
4. **The game believes it is over.** Ten seconds of nothing. No music, no key, no joke from Lucky. It has to be long
   enough to be believed.
5. **Resolve, not rage.** The chapter takes everything and Lucky gets quiet. The magenta at the end does not shake.

## Scene-by-scene flow

Cutscene ids (CS6-nn) are script ids under `src/data/scripts/ch06_*.json`. Battle ids are keys in
`src/data/encounters.json` and `src/engine/battle/scripts/ch06.js`. Minutes are for a first-time reader.

| # | Scene | Toon | Map | Cutscenes and battles | min |
|---|---|---|---|---|---|
| 1 | Forty-five degrees | 1 | card, `ch06_apartment` | CS6-01 `ch06_start` (the lean; the amps go up; the window) | 4 |
| 2 | Pack | 1 | `ch06_apartment` | free roam; the lean taught; save. Optional: THE DEPOSIT, LINER NOTES (`ch06_hall`, `ch06_closet`) | 3 (+11) |
| 3 | Up | 1 to 2 | `ch06_stairs` | two on-map fights; the notice; save | 9 |
| 4 | Pre-loss inspection | 2 | the roof door | CS6-02 `ch06_adjuster_door`; **`ch06_adjuster`** | 5 |
| 5 | The golem | 2 | `ch06_roof` | CS6-03 `ch06_golem`; CS6-04 `ch06_broadcast`; CS6-05 `ch06_setup`; checkpoint | 5 |
| 6 | **Boss** | 1 to 3 | the roof | **`ch06_sludge_duel`**; ONE MORE CHORD | 7 |
| 7 | INTERMISSION | none | black | CS6-06 `ch06_intermission` (ten seconds; the card; DISC 2) | 1 |
| 8 | The asteroid | 2 to 0 | `ch06_asteroid` | CS6-07 `ch06_debris`; the search; CS6-08 `ch06_case` | 6 |
| 9 | Resolute | 0 | `ch06_asteroid` | CS6-09 `ch06_deposit_back`; CS6-10 `ch06_resolve`; save; title | 3 |

Four encounters: two on-map fights, one scripted fight that can be lost, and the Duel, which cannot be won or lost.
Party level on the critical path: 18 at the card, 19 after the Adjuster.

**Flag spine.** Gating lives only in entity and exit conditions, so `__slime.warp` and `setFlag` can jump a test to any
scene.

```
TITLE -CONTINUE (flags.ch5Complete)-> ch06_start: state.chapter = 6, ch6Started, vars.ch06SaveBase, PLANET: FAR
ch06_apartment  ch06_leanTaught -> S door
ch06_stairs  two chokepoints -> the top landing: ch06_noticeSeen, save -> the roof door
  -> ch06_adjuster_door -> ch06_adjuster -> ch06_adjusted -> PLANET: NEAR
ch06_roof  ch06_golem -> ch06_broadcast -> ch06_setup -checkpoint- ch06_onRoof
  -> ch06_sludge_duel -> vars.ch06_dealt, vars.ch06_lastChord -> ch06_collided (the losses)
  -> ch06_intermission -checkpoint, map ch06_asteroid- flags.disc2
ch06_asteroid  ch06_debris -> three things searched -> ch06_case -> ch06_guitarLost -> ch06_deposit_back -> money 0
  -> ch06_resolve (+resolve, Lucky) -> ch6Complete -save-> ch07_start
Side flags (never gate the spine): cleared_<enemyId>, trig_<map>_<id>, ch06_depositHeld, ch06_patched, ch06_scraped,
ch06_receipt, ch06_depositDone, ch06_linerNotes, ch06_sawRack, ch06_sawRecords, ch06_talkedKurt.
```

## Maps

All maps use the ARCHITECTURE section 4 format. Coordinates are left to the build and the playthrough test reads them
from the data. Every map has `"encounters": { "rate": 0, "pool": [] }` and a `next` line at every step of the critical
path.

| id | Name | W x H | Tileset | Exits | Save |
|---|---|---|---|---|---|
| `ch06_drift` | Space, for the pan in CS6-07 | 40x14 | `space` | none | no |
| `ch06_apartment` | Phoenix's apartment (a copy) | 16x14 | `interiors` | W -> hall; S -> stairs | by the sofa |
| `ch06_hall` | The hallway | 16x14 | `interiors` | E -> apartment; W -> closet | no |
| `ch06_closet` | The Sanctuary | 16x14 | `interiors` | E -> hall | no |
| `ch06_stairs` | The stairs up | 16x32 | `interiors` | S -> apartment; N -> roof | the top landing |
| `ch06_roof` | The roof | 24x18 | `minneapolis` | S -> stairs, until the setup | checkpoint |
| `ch06_asteroid` | An asteroid | 20x14 | `space` | none | end of chapter |

- **`ch06_apartment`**, `ch06_hall` and `ch06_closet` are copies of Chapter 5's, so the shipped maps and their tests
  are not touched. Everything loose is against the east wall: the coffee table, the kanban door, the toaster, twenty
  cups in one bag. The three amps are on the ceiling at the end of their cables. The window shows the sky, and the sky
  has a planet in it.
- **`ch06_stairs`** goes up from the band's landing: two flights, a landing between them, a top landing. Other people's
  furniture has come out of other people's doors. The building is empty (CS6-01 says why). At the top: a save point, a
  framed sign and the roof door.
- **`ch06_roof`** is snow, a parapet, two air handlers and a water tank. The north half of the screen is sky: the tower
  across the street, with Kurt on it, the yacht, and the planet behind both. The planet is one
  sprite with six sizes. The pod rack is beside the stairs.
- **`ch06_asteroid`** is a bare rock in black, bigger than one screen by four tiles. The couch, the synth, the pod on a
  tether. Rocks drift past very slowly. One of them has a piece of a lane stripe on it.

## The lean

The chapter's one field rule. Kurt is tuning. He turns a peg every twelve seconds, and it changes which way is down.

- **What the player sees.** The tilt of the first shot (`camera.tilt`, 45) holds for the length of CS6-01. Then the
  camera stands up and the room does not: everything loose is against one wall, and sprites stand one pixel into the
  slope. `say phoenix` "My brain thinks we're used to it." *(new)* Playing on a rotated screen would break the integer
  pixels and the arrow keys.
- **Walking** downhill is half again as fast. Uphill is two thirds. Standing still is standing still. Nobody slides who
  did not ask to.
- **The note.** Two seconds before it, dust falls from the ceiling and a low note starts under the music. The note
  bends, the word WOMMM goes by, small, at the edge of the screen, and the lean flips. Everything marked `loose` slides
  across the floor until something stops it. It pushes people out of the way (`word` BONK) and it does not hurt them.
- **What it is for.** A washing machine blocks a flight. Wait, and it does not. Every route is open in one lean or the
  other, so a wait of twelve seconds is the longest the player is ever stuck. The clock holds while a box, a menu or a
  script is open.
- **In a fight** on the stairs the stage leans too. Each round is DOWNHILL: YOU or DOWNHILL: THEM, on a slip beside the
  SETLIST, turn about. PHYS hits thrown downhill do half again. PHYS hits thrown uphill do two thirds. Sound does not
  care which way is down.

## Cutscenes

Format: numbered steps, EventRunner commands in short form. `say X` is `{"say": ..., "who": X}`. Portraits are named
where they are not the default. `tip` is the beige onboarding window. Bajonka is seen doing regular dog
stuff and nothing else (Lucky's answers, 1).

### CS6-01 `ch06_start` (chapter entry) Toon 1

1. `camera fade out`. `set` `state.chapter = 6`, `flags.ch6Started`, `vars.ch06SaveBase`. `music` null.
2. `card` CHAPTER 6, PLANETS COLLIDE, pattern `space`. The card is crooked. Nobody corrects it.
3. `teleport` `ch06_apartment`. `camera tilt` 45, already leaning when the lights come up. The four of them hold on to
   things: Lucky to the radiator, Phoenix to Lucky, Sticky to the floor, by being Sticky. Diego is standing normally,
   at an angle.
4. `say diego` "Did I do that?" *(new)* He looks at his amp. It lifts off the floor, turns over once and goes up to the
   ceiling on its cable. The other two follow. `word` a small BONK, three times.
5. `say phoenix portrait:phoenix_melting` "My brain thinks you clicked it on. My brain thinks that isn't what clicking
   it on does." *(new)*
6. `camera pan` to the window. `insert` `obj_window_planet`: the sky over Minneapolis, with a second planet in it.
7. `say lucky` "What is that?" *(new)*
8. `say phoenix portrait:phoenix_tired` "My brain thinks that's Wisconsin. My brain has seen the pan." *(new)* (the
   cake pan at the Library; Lucky's answers, 2)
9. `say diego` "It's closer than usual, man." *(new)* `deadline` label PLANET, value FAR.
10. The first note. Dust, the low end, the flip. The coffee table goes back the way it came. `sfx` everything in every
    cupboard in the building.
11. `say shannon` from the armchair, which has crossed the room with her in it: "That's not weather. That's somebody
    playing." *(new)*
12. Diego has his eyes shut and one hand on the wall. `say diego portrait:diego_peace` "He's not
    playing yet, man. He's tuning." *(new)* `say diego` "It's coming from up top. Across the street." *(new)*
13. `say lucky portrait:lucky_rage` "Thirty days. We had the guitar back for one night." *(new)* `say lucky` "Get the
    amps." *(new)*
14. The amps come along the ceiling on their cables, like balloons. `camera tilt` 0. `say phoenix` "My brain thinks
    we're used to it." *(new)*
15. `tip` "The low note changes which way is down. Loose things slide. If something is in the way, wait." *(new)* `set
    flags.ch06_leanTaught`. `music` `ch06_tuning`. Control. NEXT: "Take it to the roof. The stairs."

What can be looked at in the room: the amps ("They have never wanted to go to rehearsal this much." *(new)*); the
coupon, dark; the fridge, open, everything in it on one shelf; the window; and a paper that has come out from under the
front door, three days of footprints on it. `insert` `obj_evac_notice`: "ALL RESIDENTS WERE EVACUATED ON DAY 28. IF YOU
ARE READING THIS, YOU ARE IN ARREARS." `say phoenix` "My brain thinks they knocked. My brain thinks we were being
quiet." *(new, both)* Shannon: "I'm going to make a call. I need a radio with a door on it." *(new)* Bajonka is by the
sofa. The sofa has not moved.

### CS6-02 `ch06_adjuster_door` Toon 2

1. The top landing. A tripod with a lens, a rubber stamp on an arm and a lanyard is measuring the roof door.
2. `say adjuster` "Good evening. I am here about the loss." *(new)* `say lucky` "What loss?" *(new)* It looks at its
   watch. It has a watch. `say adjuster` "I am early." *(new)*
3. `insert` `obj_claim_form`: "CAUSE OF LOSS:" and, already typed, "TENANT NOISE." *(new)*
4. `say phoenix portrait:phoenix_melting` "My brain thinks it's blaming us for something that hasn't happened yet."
   *(new)* `say adjuster` "It saves time." *(new)*
5. `say adjuster` "Sit down for a minute first. A rested claimant is easier to read." *(new)* `party heal`.
6. `battle ch06_adjuster`. Won: `say adjuster` "I will put: ACT OF GOD." *(new)* It folds up. `set
   flags.ch06_adjusted`. The roof door is open. `deadline` value NEAR.

### CS6-03 `ch06_golem` (`ch06_roof.onFirstEnter`) Toon 2

1. The band comes out with their amps over their heads on cables. Snow is falling up.
2. `camera pan` up, slowly, past the parapet, the street and forty floors of tower. Kurt Breezestein is standing on it.
   He is bigger than the top ten floors. Rust, cable for a beard, a girder with strings. He has his hand up.
3. `wait 2500`. The hand is still up.
4. It comes down. The air bends (`camera bend`), then the sound arrives. `word` "D", one letter, the size of a car. It
   does not fade. It hangs over the street.
5. `say diego` "That's Kurt Breezestein, man. They disqualified him for tonnage." *(new)*
6. `say phoenix portrait:phoenix_melting` "My brain thinks that was one letter." *(new)*

### CS6-04 `ch06_broadcast` Toon 1

1. A yacht comes down through the snow and stops, level with the roof. `music` `ch03_yachts`, very quiet and very
   pleasant. Laserstein is on the deck in a chef's coat with a drink that glows. He has a microphone.
2. `say laserstein` "Good evening, leaseholders. Please remain where you are." *(new)*
3. `say laserstein` "I have reviewed the inhabitants. They are corrupt. It gives me no pleasure. It gives me some."
   *(new)*
4. `say laserstein` "God wants the real estate cleared. He was very specific about the parcels." *(new)*
5. `say lucky portrait:lucky_rage` "God does not want an apartment in Minneapolis!" *(new)*
6. He turns to the tower and he is gentle about it. `say laserstein` "Again, Kurt. From the top. He loves this one."
   *(new)* Kurt looks at the sky for a moment before he lifts his hand.
7. **What nobody says.** The building under Kurt has a sign, and the player can walk to the parapet and read it:
   "VANGUARD RECORDS. SERVERS 1 TO 6. LITIGATION HOLD: LASERSTEIN. DO NOT DESTROY." *(new)* `set
   flags.ch06_sawRecords`. No one in the band looks at it and no one brings it up.

### CS6-05 `ch06_setup` Toon 1

Control on the roof first, for as long as the player likes: the parapet, the sign, the planet, and the pod rack beside
the stairs, "VANGUARD EMERGENCY ESCAPE POD. LEASEHOLDERS IN GOOD STANDING." with one pod in it (`set
flags.ch06_sawRack`). `say phoenix` "My brain thinks that isn't us." *(new)* NEXT: "Set up by the water tank."

1. The amps are tied to the water tank, the air handler and Sticky. Cables down. Lucky plugs in. `word` KA-CLUNK.
2. `say sticky` WHIRRR. CLANK. He looks at Kurt. He looks at his sticks.
3. `say lucky portrait:lucky_rage` "He's got one chord. We've got four people. We push back." *(new)*
4. Lucky counts it in: "One, two, three, four!" Kurt has not moved. It is a very long time until his one.
5. The band is healed while the screen is dark, so the Duel is always fought from full. `save auto`. `set
   flags.ch06_onRoof`. `battle ch06_sludge_duel`.

### CS6-06 `ch06_intermission` no Toon

1. The Duel ends on the first frame of the last chord. The picture and every sound stop together. Black. Not a fade.
2. **Ten seconds.** After the first, one word, small, white, in the middle: **INTERMISSION**. No music, no cursor, no
   blink. No key does anything, the pause key included.
3. In the dark the collision is applied (What the collision takes), `flags.ch06_collided` and `flags.disc2` are set and
   there is a `checkpoint`, already standing on `ch06_asteroid`. `hold` keeps the player's place outside the pages. A
   player who believes it and quits is not punished: CONTINUE lists the pages with one more row on top, under the
   cursor, `INTERMISSION 13:54 LV19`, hint "It was still on." *(new)*. It opens on step 4 of this scene. No page is
   written, and the older pages can still be picked. Once the card is turned the place is let go and the row is gone.
4. A card, in the game's own title lettering: **PLEASE TURN THE CARTRIDGE OVER.** It waits for confirm. On confirm it
   turns, in four frames. There is fine print on the back, too small and too short a time to read. Chapter 7 finds it.
5. One save row, as the clipboard draws it: `PAGE 1  CH6 13:54 LV19`. The first six letters are struck out and typed
   over, one at a time: `DISC 2`. `wait 1200`.
6. Nobody says anything in this scene. Lucky is not in on it.

### CS6-07 `ch06_debris` Toon 2 to 0

1. Black, and then stars. A pan across space, six seconds, no sound: a rock, a rock, a street light still on, half of a
   billboard (NOW LEA), a rock. No van.
2. An asteroid. The apartment couch. Phoenix's synth, on its stand. Bajonka on the cushions, chewing a bone. A pod on a
   tether, its door open, a wire hanging out of the dash. `wait 2000`.
3. The band comes out of the pod one at a time. Diego last, folded in half. They breathe. `sfx` that, and it is the
   first sound since the chord.
4. Control, as Lucky, pale. No tag, no music. NEXT: "Find the case."

**The search.** Three things, in any order. Each is one line and Lucky says none of them.

| Where | Narrator, all *(new)* |
|---|---|
| under the couch cushions | "Crumbs. A remote. It is not under here." |
| behind the synth | "The synth's own cable, coiled. Somebody coiled it. It is not back here." |
| the pod's locker | "A flare. A blanket. A lease. It is not in here." |

The edge of the rock can be looked at, too: "That way was home. That way was also home." *(new)* Diego and Phoenix say
nothing if they are spoken to. After the third, NEXT: "Ask her."

### CS6-08 `ch06_case` Toon 0

1. `say lucky portrait:lucky_deflated` "Bajonka... where is the case? Where is my guitar?"
2. She stops chewing. `face` away. `wait 2500`. Nothing in the game makes a sound.
3. Lucky's color goes, in three steps: pink, pale pink, a pink that is nearly not one. `fieldStatus` `lucky_deflated`.
4. `camera pan` to the pod. The door is open on the second seat. The Tinny Ride Cymbal is in it. It is wearing the seat
   belt. `wait 2000`.
5. `say narrator` "She saved the cymbal." *(new)* Nobody says the other half.
6. In the cup holder: Little Guy, if the band has him. In the front seat: Shannon, headset on, a cigarette going in a
   sealed atmosphere, her back to everyone. `say shannon small:true` "...no, the whole planet. Yes. I'll hold." *(new)*
7. `set flags.ch06_guitarLost`.

### CS6-09 `ch06_deposit_back` Toon 0

1. Phoenix is at the edge of the rock, looking at the dust. Their glasses slip down their face.
2. `say phoenix portrait:phoenix_tired` "My brain thinks the landlord is going to claim this was our fault. We are
   never getting that deposit back."
3. With `flags.ch06_depositDone`: `say phoenix` "My brain thinks I scraped the closet." *(new)*
4. `moneyTick` to 0, label PLANET. `say narrator` "The {n} dollars were in the van." *(new)* It reads what the band
   really had. It is the only time anyone says where the van was.
5. `sprite phoenix phoenix_melt`, then the puddle. They pool into the cushions. Diego sits down beside them and pats
   the cushion. Sticky: "WHIRR." It does not get to the clank.

### CS6-10 `ch06_resolve` (the stinger) Toon 0

1. Lucky, alone in the frame. They look at their hands. `wait 2000`. `menu` as an insert: Lucky's page. INSTRUMENT:
   `—`.
2. They look at the couch: a puddle, a man patting it, a robot, a dog with a bone.
3. The color comes back from the feet up, in five steps, and it goes past pink. Magenta. The rage sheets shake by one
   pixel. This one does not. `sprite player lucky_resolve`. `give` node `resolve`, no toast.
4. `music` `ch06_resolve`: one low note from the synth, held, and then a second one under it.
5. Lucky walks to the edge of the rock and points at a star.
6. `say lucky portrait:lucky_resolve` "Get the synth in the pod. We're finding Laserstein. And we're getting a new
   guitar."
7. `wait 1800`. Nobody cheers. Diego stands up. The puddle lifts one eye.
8. `caption`, bottom corner: "END OF DISC 1."
9. `insert` the EQUIP page, both rows: PHOENIX, INSTRUMENT: SYNTH. LUCKY, INSTRUMENT: `—`. `wait 1600`.
10. `set flags.ch6Complete`. `save` prompt "INITIAL HERE TO END DISC 1". The rows on it read DISC 2. Nobody mentions
    it: that joke is Chapter 7's. `nextChapter`.

## What the collision takes

Lucky's decision (`docs/PROGRESSION.md`, Decisions 2), applied once, in the dark, by one command.

| Goes | Stays |
|---|---|
| Lucky's and Phoenix's instruments, on them or in the bag | Diego's Strat; Sticky's sticks |
| every RIG | every WEAR that somebody has on |
| every WEAR in the bag | every sticker: one on a lost instrument goes back on the sheet |
| all the money (shown in CS6-09) | consumables, jammies, nodes, words |
| the Folding Table, which Chapter 7 finds floating | every other key item, the Pothole Invoice first |

- Phoenix gets `synth` (INSTRUMENT, "It came with the couch." *(new)*). Chapter 7 gives it numbers worth using.
- Lucky's slot is empty and reads `—`, not the small dash an empty slot has always had. Its help line: "Nothing."
  *(new)*
- **Fair warning.** The top landing, on the critical path, has a framed sign: "IN AN EMERGENCY, LEAVE YOUR BELONGINGS.
  THE BUILDING WILL KEEP THEM." `say phoenix` "My brain thinks we should wear anything we like." *(new, both)* The save
  point is beside it. The game does not say more than that.

## Battles

The modeled figures are 200 seeded fights a case on the shipped `BattleModel`, with the band of the Chapter 6 start
save: level 18, starting instruments.

**The stairs.** `ch06_landing` (two Moving Dollies and an Exit Sign) and `ch06_spin_cycle` (a Loose Washer and an Exit
Sign). 35 XP and $6 each. On NORMAL the first costs 30% of the party's HP to a band that only STRUMs and 17% to one
that spends AMP. The second costs 32 and 13%. The first one teaches the lean in a fight: `tip` "Downhill hits harder. The slip says whose
round it is." *(new)*

### `ch06_adjuster` THE CLAIMS ADJUSTER

Scripted, `noFlee` ("It has your address." *(new)*), losable, 170 XP, $10. Background `stairwell`.

The one rule: **the deductible.** Every hit on it loses the first 30 points. A hit under that does nothing, and the
number says so: `0`, "Below the deductible." The deductible is on the slip beside the SETLIST. It goes up by 5 at the
end of every round and stops at 60.

- Many small hits are worthless. One big one is worth the AMP. Sticky's thirteen and Down the Stairs are the wrong
  tools, and Heavy, Power Chord and a crit are the right ones. PUNK is worth saving for one word.
- Its turn is two Stamps (PHYS 70 each). Every fourth round it announces ACT OF GOD (NOISE 100, everyone), and BZZZZT
  cancels it: "Not covered." *(new)*
- It is the opposite of the next fight, on purpose. Here the size of a number is all that matters.
- From the fifth round Phoenix says "My brain thinks one big one." *(new)*
- **Modeled,** wins in 100 on EASY / NORMAL / HARD. A player who spends AMP on single hits: 100 / 100 / 100. One who only
  STRUMs: 100 / 92 / 61. One who leans on the grid: 100 / 79 / 45. The band sits down first, so it always starts full.

### `ch06_sludge_duel` BOSS: KURT BREEZESTEIN, "The Sludge Duel"

The whole band, on the roof. `noFlee` ("To where?" *(new)*). `noLose`. Song `ch06_one_chord`, all of it. Background
`ch06_sky`. It is the standard boss screen: his name, his bar, the SETLIST.

The one rule: **every input works.**

- **The bar.** It is labeled GRAVITY. It is the color, size and place of every boss's HP bar. It fills. Over the six
  rounds it reads 12, 26, 42, 60, 80 and 100, and nothing in the game changes those six numbers.
- **The numbers.** He has 10 DEF and he takes everything. Hits print in white and crits in yellow, at full size, from
  the same formula as every other enemy. Rust comes off him in sheets. The total is kept in `vars.ch06_dealt`. In
  Chapter 8 damage is what cracks the planet, and he remembers this.
- **HEAVIER RIFF.** For this fight Lucky's RIFF window opens on a new row: HEAVIER RIFF, 4 AMP, HIGH, single, POW 200,
  and 80 more every time it is used. No cap. About 170 the first time and 445 the fifth, in a starting guitar. They are
  the biggest numbers the player has ever seen.
- **Everything else works too.** TEMPO DOWN lands on him. DAZED costs him his turn. BZZZZT cancels it. Either one saves
  the band that round's damage. The letter comes out anyway. My Brain Thinks scans him: "My brain thinks he isn't mad
  at us. My brain thinks he can't see us." *(new)* GRAVITY still climbs.
- **BAJONKA** is gray, for the first time: "She isn't here." *(new)* Nobody has time to wonder.

**He plays one chord.** It takes the whole fight, and the word takes as long as the chord does. He has one turn a
round, at the bottom of the SETLIST. Each one adds a letter to the sky, and the letters stay up: D, DO, DOO, DOOO,
DOOOO, and an M.

| Round | GRAVITY | His turn | What happens |
|---|---|---|---|
| 1 | 12 | the D is still ringing: nothing lands | Diego is REVERENT. The three lines about the bar |
| 2 | 26 | O (NOISE 75, everyone) | the planet moves one size up. Sticky starts to spark |
| 3 | 42 | O (100) | the amps pull at their cables. `word`s slide toward him |
| 4 | 60 | O (130) | **Laserstein leaves.** Diego comes back |
| 5 | 80 | O (160) | the planet is most of the sky. The HUD's frame bends |
| 6 | 100 | M | the planet is the sky. ONE MORE CHORD |

- **The label.** Start of round 1. `say lucky` "That's not a health bar." `say phoenix portrait:phoenix_deadpan` "My
  brain thinks it's a weather report." `say lucky portrait:lucky_rage` "We'll hit it anyway." *(new, brief, all three)*
- **REVERENT.** Diego, rounds 1 to 3. He stands with his hands down and his eyes wide. He can be hit and healed and he
  does not act, and no cure touches it: "He does not want to be cured." *(new)* A line on each of his turns: "Man.
  Listen to that LOW END." *(new, brief)* / "It's in my fillings, man." *(new)* / "He's so sad, man. Can you hear that?
  That's not a mad chord." *(new)* At the top of round 4: "Okay. I'm back. I'm sorry, man. Let's go." *(new)* It is the
  only true thing anybody says about Kurt in this chapter, and Chapter 8 is built on it.
- **GRINDING.** Sticky, from round 2. `say narrator` "The next snare hit is in fifteen minutes. Sticky is trying to
  wait." *(new)* He sparks for 5% of his HP at the end of every round. Playing a grid riff, in thirteen, stops it for
  that round. It is the wrong song and it is the only one that does not hurt.
- **TALK**, from round 4. Diego has one handle: **HEY, MAN.** `say diego` "Hey, man! HEY! WHO TOLD YOU TO PLAY THIS?"
  *(new)* Kurt's eyes move, once. The chord is louder than Diego is. "He can't hear you. It's the volume." *(new)* `set
  flags.ch06_talkedKurt`.
- **The tell.** Round 4, before anyone acts. `say laserstein` "Lovely. I have a dinner." *(new)* The yacht's engine
  lights and it is a line and then it is nothing. The pleasant music goes with it. `say phoenix
  portrait:phoenix_melting` "My brain thinks he knows how it ends." *(new)* Behind the band, on the stairs, the pod
  rack is empty. It is drawn and it is not mentioned.
- **If the band falls early.** Nobody loses. GRAVITY climbs through the rounds that are left, one honest number at a
  time, and Lucky gets up at 1 HP for the end. The fight has no game over, because the ending is the same.
- **ONE MORE CHORD.** GRAVITY 100. The SETLIST is empty. Everyone is standing, whatever their HP was. The command
  window opens and it has one line in it: **ONE MORE CHORD**. It waits for as long as the player does. The roof is
  splitting behind it (Toon 3, the panel tears). The player presses it. Lucky, magenta, arched back, screaming, three
  eyes open. POW 835. The number is real and it is about 850. It is on screen for six frames, it goes in
  `vars.ch06_lastChord`, and on the seventh there is no picture and no sound.
- Reward: nothing. No sting, no rewards window, no XP.
- **Modeled,** the band's HP at the last chord on EASY / NORMAL / HARD. One that only hits him: 40 / 52 / 58% lost. One that
  heals: 25 / 34 / 41% lost. Three bands in 200 were wiped on HARD, and they saw the same ending. It is meant to look like
  a fight that can be won.

## Party and progression

| Where | XP | Running | Level |
|---|---|---|---|
| start, critical path | | 1,971 | 18 |
| the stairs, two fights | 70 | 2,041 | 18 |
| the Adjuster | 170 | 2,211 | 19 (at 2,090) |
| the Duel | 0 | 2,211 | 19 |

240, against PROGRESSION's 245. There is no optional fight and no jammy here: the ten jammy fights are in the other
chapters. No tier opens. The verb the chapter gives is **RESOLVE**, Lucky's story node: a riff, 4 AMP, BRISTLING for
three turns without the DEF penalty. HEAVIER RIFF and ONE MORE CHORD go down with the guitar.

## Enemies

Stats are HP / ATK / DEF / SPD.

| id | Name | Size | Stats | Moves |
|---|---|---|---|---|
| `moving_dolly` | Moving Dolly | 32 | 280 / 44 / 14 / 17 | Roll (PHYS 70); Somebody Else's Couch (PHYS 100, then it misses a turn) |
| `exit_sign` | Exit Sign | 32 | 260 / 42 / 16 / 14 | This Way (one member to the bottom of the SETLIST); Flicker (30% DAZED); Buzz (NOISE 50, everyone) |
| `loose_washer` | Loose Washer | 48 | 720 / 54 / 24 / 13 | Spin Cycle (PHYS 45, three hits); Walk (moves up the SETLIST); Out of Balance (ATK up) |
| `claims_adjuster` | CLAIMS ADJUSTER | 48 | 1480 / 45 / 18 / 9 | Stamp; Act of God |
| `kurt` | KURT BREEZESTEIN | 96 | bar: GRAVITY; 38 ATK, 10 DEF | the chord. `boss`, `actsLast`. He stands lower than the rest, with Lucky at his hand |

Scan lines, all *(new)*: "My brain thinks it's still trying to help somebody move." / "My brain thinks that's not the
exit. My brain thinks there isn't one." / "My brain thinks somebody's towels are in there." / "My brain thinks it
already wrote the ending." `dog` lines: the Adjuster asks, "Is that a dog? Is the dog on the lease?" The others have no
voice.

## Items and money

- `synth` (INSTRUMENT, Phoenix) and `deposit_receipt`, `tab_deposit` and `credit_ch06` (key items, optional). No shop,
  no new gear, no RIG. Everything sold here would be gone in an hour.
- **Drops** are things that survive: Tater Tot Hotdish, Jumper Cables, a Half-Ounce.
- **Money.** $4 in, $26 at the roof, $0 at the end. This is the only chapter so far that ends on nothing at all.

## Sidequests

**THE DEPOSIT.** On the counter, under a magnet: Kevin's clipboard, and on it Phoenix's MOVE-OUT CHECKLIST. *(new)*
`say phoenix` "My brain thinks if we leave it nice they have to." *(new)* Taking it is the tab (`tab_deposit`). Three
lines, any order, about eight minutes.

1. **PATCH THE CRATER.** The kanban door is leaning on the west wall. [Kick it loose]. At the next note it crosses the
   room and lies down over the hole, exactly. "It fits. It is a refrigerator door. It fits." *(new)* `ch06_patched`.
2. **SCRAPE THE SANCTUARY.** The closet. Five presses along the walls. The fur comes off in one piece and keeps the
   shape of the room. "Lucky holds it for a second." *(new)* `ch06_scraped`.
3. **FIND THE RECEIPT.** Not in the fridge, not in the Tupperware. Shannon has been sitting on it since she moved in.
   `give deposit_receipt`: "SECURITY DEPOSIT: $900. HELD." *(new)* `ch06_receipt`.

Back to Phoenix. Every box is ticked and they initial it. `say phoenix` "My brain thinks we're getting it back."
*(new)* It is the happiest they are in the chapter. `set flags.ch06_depositDone`. The tab is struck through. It pays
nothing, on purpose. Disc 2 mail reads the flag: DEPOSIT REFUND: $0.00.

**LINER NOTES.** The Sanctuary's guest book, on a string by the bulb. One page is used. "LUCKY. DAY 9. NICE AND QUIET.
HATED IT." and under it, in somebody else's hand: "BASS: DALE NIXON. ONE SESSION. UNPAID." *(new)* `give credit_ch06`.
`say phoenix` "My brain thinks there was only room for one." *(new)* A save without `credit_ch05` finds that tape under
the bucket.

**The cat** is not in this chapter. The shelf is empty and the bowl downstairs is somebody else's business. Chapter 7
says she is fine.

## Fourth wall

The brief's two rules, and nothing added to them. Lucky argues with the bar's label at the start of the Duel. After ONE
MORE CHORD Lucky says nothing to the machinery for the rest of the chapter. INTERMISSION, the card and the save row are
the game talking to the player with nobody in the room.

## Audio

- **`ch06_tuning`**: the low note alone, indoors, very quiet.
- **`ch06_one_chord`**: the chapter's song, on the roof. One chord at 13 beats a minute. It is the first song in the game where a bar lasts longer than a turn.
- **`ch06_resolve`**: two low notes and then the title melody's first bar, at half speed, on the synth. It plays once.
- `ch03_yachts` for the broadcast. `battle` for the stairs and the Adjuster.
- New SFX: `lean_low`, `lean_slide`, `letter_land`, `rust_sheet`, `sticky_spark`, `yacht_jump`, `pod_air`,
  `adjuster_stamp`, `cups`, `cloth_pat`.
- **Silence is scored.** From the cut to the pod door opening there is no sound at all, about thirty seconds.

## Content inventory

- **Map sprites:** `kurt_tower` (64x96: hand up, down, looking up, eyes), `yacht` (three frames and the line),
  `planet_two` (six sizes), `amp_float`, `adjuster_map`, `dolly_map`, `exit_sign_map`, `washer_map`, `lucky_resolve`
  (variant), Phoenix's puddle on the couch, `bajonka` with a bone, `shannon` in a headset.
- **Portraits:** `lucky_resolve`, `adjuster`.
- **Battle sprites:** `kurt_b` (96: hand up, down, hit, looking), the four enemies above, `diego_battle` (reverent),
  `sticky_battle` (grinding), `lucky_battle` (the last chord).
- **Objects:** the window, the evacuation notice, the claim form, the frame sign, the records sign, the pod rack full
  and empty, the pod, the couch, the synth, the cymbal in a seat belt, the cup holder, the checklist, the guest book,
  the cartridge card front, edge and back.
- **Words:** the six letters of DOOOOM as separate objects.
- **Data:** seven maps, about six script files, `npcs/ch06.json`, four encounters, five enemies, `scripts/ch06.js`.
  Battle backgrounds: `ch06_sky` in six sizes. The `space` tileset gets asteroid ground.
- Kurt matches `kurt_map`, which is already drawn: rusted iron, cable beard, furnace-slit eyes, girder guitar. An
  original design, not a likeness of anyone. Lucky has three eyes in every new drawing.

## Engine extensions required

| # | Extension | Where | Fallback |
|---|---|---|---|
| E6-1 | `lean` on a map: a direction, a period, `loose` entities that slide, walking speed by slope; it holds while a window is open | `ExploreScene`, `Entities`, a pure `Lean.js` | each blocked flight has a [Wait for it] choice that moves the thing |
| E6-2 | A lean in a fight: a PHYS multiplier by side and round, set by the script | `BattleModel` | ATK UP on the side that is uphill |
| E6-3 | `traits.deductible` with a number a script can raise | `BattleModel` | a DEF that goes up each round |
| E6-4 | A bar beside honest numbers: `traits.unmoved` prints real damage in white and yellow, books it and takes nothing | `BattleModel`, `BattleHUD` | the gray numbers of the Tall Guitarist |
| E6-5 | REVERENT and GRINDING; `ramp` with no `max`; an encounter's own riff (`loan`) | `statuses`, `BattleModel`, `setup` | DAZED three times; scripted damage |
| E6-6 | A command window with one scripted command, over a bent HUD | `BattleModel.prompt`, `BattleScene` | `prompt` in its usual window |
| E6-7 | `endCut` on an encounter: the battle ends on a frame with every voice cut, and black holds across the scene change | `BattleScene`, `Audio`, `EventRunner` | a zero-length fade |
| E6-8 | `IntermissionScene`: ten seconds that take no input, the card, the save row typed over | a new scene | three `caption`s and a `wait` |
| E6-9 | DISC 2 on a save row: `slotRows` writes DISC 2 for PAGE n while the save has `flags.disc2` (same six columns), and the hint keeps the page number | `SaveSlots`, `GameState.peekSave` | none needed |
| E6-10 | `{"take": {"collision": true}}`: the table above, once, in pure code; `—` for a slot that was emptied | `Inventory`, `Party`, `MenuScene`, the font | a list of `take` commands |

E6-1, E6-3 and E6-8 are used once. Chapter 8 reuses E6-4 and E6-5 (it is the same HUD) and every later chapter reads
E6-9. Nothing here changes the save format. The save stays `version: 2`.

## Tests

- **Fast.** `data.test`: ids resolve; the comic's lines are present and exact; every `next` step says something; no
  script says what the records sign says; Bajonka has no line, and no move or anim outside a `blackout` except a short
  list of regular dog anims (the chew, which is her idle on the couch; the group in `data.test` holds the list); Lucky says
  nothing to the machinery after ONE MORE CHORD; every loose thing leaves a route open in one lean or the other.
  `battle.test`: GRAVITY reads 12, 26, 42, 60, 80, 100 whatever the player does, with every riff, word and item in the
  game tried on it; the sum of the printed numbers is `vars.ch06_dealt`; an early wipe reaches the same end; the
  deductible; REVERENT and what does not cure it. `field.test`: the lean's clock; what the collision takes from a full
  bag, an empty one and a sticker on a lost instrument.
- **`tests/chapter6_engine.mjs`**, on the chapter's own maps: the lean with a box open, the one-line window, the cut to black (no
  voice is sounding on the next frame), ten seconds with every key pressed, a reload in the middle of the ten, the save
  row.
- **`tests/chapter6.mjs`**, honest: `ch06_start.json` to the title with every canon line in order. The intermission is
  timed in real time, once, without `?fast=1`. It writes `ch07_start.json`.
- **`tests/chapter6_wrong.mjs`**, the twin: the Adjuster lost and retried; the Duel with TUNE only, with a wipe in
  round 3, and with everything healed; HEY, MAN; quitting during INTERMISSION; THE DEPOSIT done and not done; asking
  her before the search; a bag full of gear nobody is wearing.
- Every earlier chapter's suites stay green.

## Build slices

(1) Engine: E6-1 to E6-10. (2) Maps and cutscenes, card to title. (3) The stairs fights, the Adjuster and the Duel. (4)
Art and sound. (5) The proof, `ch07_start.json`, Chapter 7's stub, the bible and the roadmap. One pull request.

## Risks and cuts

**Risks.**

1. **Ten seconds of black looks like a crash.** That is the joke, and the word INTERMISSION is there from the first
   second. A player who closes the window loses nothing.
2. **An unwinnable fight can feel like a cheat.** It is seven minutes, it cannot be lost, it hands out the biggest
   numbers in the game, and the bar never pretends. Its label is argued about before the first hit.
3. **The lean could annoy.** It never moves the player, never hurts, and is never the only way through for more than
   twelve seconds.
4. **Nobody noticing the gear is about to go.** The sign and Phoenix's line are on the critical path beside a save.
5. **Three quiet scenes in a row** after a loud one. They are short, and the search gives the player something to do.

**Cuts, in order.** The first is cut first.

1. The hallway map: the apartment's west door opens on the closet.
2. The second stairs fight. Its XP moves to the Adjuster.
3. The lean in fights (E6-2).
4. The Adjuster's watch, form and announcement, down to the rule.
5. THE DEPOSIT, to two lines.
6. GRINDING, to a sprite.
7. The lean in the field, to its fallback.
8. The search, to one line.

**Never cut:** the bar's label and its six numbers; HEAVIER RIFF; REVERENT; Laserstein leaving; ONE MORE CHORD; ten
seconds; the card; DISC 2; the look away; the cymbal in the seat belt; the deposit line; Lucky's last line; the dash.

## Lucky's answers

1. **Bajonka on the couch.** She can do regular dog stuff where the player can see it. She chews the bone, she stops
   chewing, and she looks away. The hotwiring is not regular dog stuff, so nobody sees it and nobody mentions it.
2. **The second planet is Planet Wisconsin**, by one line of Phoenix's about the Library's cake pan.
3. **The stairs are on the critical path**, with two ordinary fights and the Claims Adjuster, about 14 minutes. They
   are where the chapter's one level comes from.

## Calls made in this spec

**Story and staging.**

1. **The camera stops leaning after the first scene** and the room does not. Forty-five degrees is a shot, not a
   control scheme.
2. **The chord is one word**, DOOOOM, a letter a round. The comic says "impossibly slow" and this is how slow.
   Everything the band feels before the roof is him tuning, so the comic's single chord stays single.
3. **The planet was evacuated** on Day 28 and nobody told the band, because they were on mute. Planets break in this
   chapter, and this is why nobody is hurt.
4. **The evidence is only a sign.** The comic's outline says why Laserstein wants the planet gone. The brief says it
   goes unmentioned, so the player can read it and no character does.
5. **Kurt does not speak**, and he hesitates once. Diego hears that the chord is sad.
6. **The pod is seen before it is gone**, twice: full on the roof, empty in round 4. Nobody says who took it.
7. **"She isn't here."** The BAJONKA command is gray in the Duel. It is the plant for the pod.
8. **The band is inside the pod** when the pan finds it, as in the comic.
9. **The narrator says "She saved the cymbal."** and stops there.
10. **The save row changes at the card**, before "END OF DISC 1.", as the brief orders it.
11. **The money was in the van.** The bible says the van is dead and nobody says it. The narrator says where the money
    was.
12. **The Folding Table is lost** though it is a key item. Chapter 7 already finds it floating.

**Systems.**

13. **No game over in the Duel.** A player who falls early sees the same ending.
14. **HEAVIER RIFF is a loan**, named in the comic, and it has no ceiling.
15. **ONE MORE CHORD does real damage**, and the number is kept.
16. **Damage dealt to Kurt is saved** for Chapter 8 to read.
17. **The Adjuster is the opposite fight.** Size of hit is everything, one door before a fight where it is nothing.
18. **The checkpoint is inside the ten seconds**, in memory. The held place is the one thing
    written outside a page, for this scene alone. The next page is the clipboard's.
19. **No shop, no gear and no jammy.** PROGRESSION's table lists ten jammy fights and twelve chapters.
20. **New names:** the Claims Adjuster, the Moving Dolly, the Exit Sign, the Loose Washer, GRINDING, HEAVIER RIFF (the
    comic's). None is a real person's.

## Defaults used

- The bible's sidequest open question 3 (sidequests are flyers, the log is TABS): THE DEPOSIT is a tab.
- Bible open question 12 is answered: the planet that breaks is Minnesota.
- `docs/PROGRESSION.md` as written for RESOLVE, the collision and the Duel's empty reward.
- The brief as written for the fourth-wall gags, the guest book, and the order of the card and the save row.

## Bible and roadmap changes the build makes

The rule about what Bajonka can be seen doing is already in the bible. The build's pull request carries these.

- **Roadmap:** Chapter 6's status; systems rows for the lean, the deductible, honest numbers beside a bar and the disc
  flip; the ledger rows below.
- **Bible:** the second planet's name, the evacuation, the pod rack, Diego hearing the chord.
- **`docs/chapters/CH06_BRIEF.md`:** the stairs, the Adjuster, HEAVIER RIFF, what each round of the Duel does.
- **`docs/PROGRESSION.md`:** RESOLVE's cost, Chapter 6's XP row, the Folding Table on the list of losses.

## What later chapters read

| State | Written | Read |
|---|---|---|
| `flags.disc2` | INTERMISSION | every save row after; Ch 7: "Where's disc one?" |
| `flags.ch06_guitarLost`; the empty slot | CS6-08; the collision | Ch 7: no RIFF, then the hubcap guitar |
| `synth` on Phoenix | the collision | Ch 7: four notes; BASS riffs transposed |
| `resolve`, Lucky's story node | CS6-10 | every chapter |
| `vars.ch06_dealt`, `flags.ch06_talkedKurt` | the Duel | Ch 8: Sludge Duel II; COMMUNE |
| `vars.ch06_lastChord` | ONE MORE CHORD | Ch 12, optional: the biggest number the guitar ever did |
| the pod, Shannon on the radio, Little Guy in its cup holder | CS6-08 | Ch 7: the hub; Ch 10: the wedding bed |
| the cartridge card's back | INTERMISSION | Ch 7: the first page of the word bank |
| the cymbal | CS6-08 | Ch 10: the fence |
| `flags.ch06_depositDone`, `deposit_receipt` (optional) | THE DEPOSIT | Disc 2 mail: DEPOSIT REFUND: $0.00 |
| `credit_ch06` (optional) | the guest book | LINER NOTES; Ch 12 |
| `flags.ch06_sawRecords` (optional) | the parapet | Ch 9 or 11, one line about Laserstein's evidence |
| $0 | CS6-09 | Ch 7 opens on it |
