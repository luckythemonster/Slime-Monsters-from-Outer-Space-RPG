# Chapter 7 Design: The Luthier of Debris

The build document for Chapter 7, the first chapter of Disc 2. It is written from `docs/chapters/CH07_BRIEF.md`, the
bible, the comic (`docs/comic-outlines/The Grand Finale Plot Outline.txt`, Beat 1) and `docs/PROGRESSION.md`, in the
shape of `docs/DESIGN.md` and `docs/chapters/CH06_DESIGN.md`. Where this document and `docs/ARCHITECTURE.md` disagree,
ARCHITECTURE wins on how it is wired and this document wins on what the chapter is. Everything the chapter needs that
the engine does not have is listed once, under **Engine extensions required**, with a fallback.

Target: about an hour and a half from the end of Chapter 6. Estimated 86 minutes on the critical path and 118 with
everything optional. It is built in two pull requests, split at the armory door.

Lines in quotes are verbatim from the comic unless tagged *(new)*. Lines tagged *(new, brief)* are the brief's own
lines. Everything tagged *(new)* can be improved. NEXT hints, choice labels, item text, notices, clauses, enemy lines
and system text are new whether or not they carry the tag.

## Pillars

1. **The voice is the weapon and nobody says so.** Lucky screams because there is no guitar. The player spends a
   chapter getting good at it, then gets the guitar back and forgets. Chapter 12 remembers.
2. **Paperwork you can stand on.** The Vanguard's fine print is a block in a fight and a bridge on the map. The text is
   real text, big enough to read, and the player walks along it.
3. **Longer is louder.** One rule runs the whole chapter: more words, more Breath, more damage, more bridge.
4. **Made of what is left.** The guitar, the pedals and the synth's upgrades come out of Disc 1's wreckage. Nothing in
   Disc 2 is bought.
5. **Reading is the unlock.** Slapped away in Chapter 2, signed blind in Chapter 3, read here. It pays at once: the
   way to Planet California is in the pages.

## Scene-by-scene flow

Cutscene ids (CS7-nn) are script ids under `src/data/scripts/ch07_*.json`. Battle ids are keys in
`src/data/encounters.json` and `src/engine/battle/scripts/ch07.js`. Minutes are for a first-time reader.

| # | Scene | Toon | Map | Cutscenes and battles | min |
|---|---|---|---|---|---|
| 1 | The newsreel | 0 | black and white cards | CS7-01 `ch07_start` | 2 |
| 2 | Meanwhile | 1 to 2 | `ch07_field`, the pod | CS7-02 `ch07_meanwhile`; CS7-03 `ch07_void`; **`ch07_first_drone`**; save (DISC 2) | 8 |
| 3 | The back of the cartridge | 1 | `ch07_field` | CS7-04 `ch07_cartridge`; the first bridge | 5 |
| 4 | Sticky's list | 1 | the forge | CS7-05 `ch07_list`; free roam | 3 |
| 5 | The neck, the hubcap | 1 to 2 | `ch07_field`, `ch07_lane` | CS7-06 `ch07_neck`; **`ch07_tow`**; CS7-07 `ch07_hubcap`. Optional: LOST AND FOUND, the crate, the cat, a cop | 14 (+18) |
| 6 | The first pedal | 1 | the forge | CS7-08 `ch07_solder`; the board; WELD; Sticky stays; Shannon joins | 6 |
| 7 | The professional | 1 | the armory door | CS7-09 `ch07_door` (Cyan, a toggle). End of part one | 4 |
| 8 | The shattered armory | 2 | `ch07_armory` | **`ch07_racks`**, **`ch07_magnets`**; the strings; save | 14 |
| 9 | Loss Prevention | 2 | `ch07_vault` | CS7-10 `ch07_vault`; **`ch07_loss_prevention`**; the pickups | 6 |
| 10 | Four notes | 1 | the forge | CS7-11 `ch07_four_notes`. Optional: SCENE STUDY | 4 (+12) |
| 11 | **Boss** | 2 | the forge | CS7-12 `ch07_repo`; **`ch07_repo_mech`**; CS7-13 `ch07_guitar` | 11 |
| 12 | Every page | 1 | `ch07_shuttle` | CS7-14 `ch07_onboarding`; CS7-15 `ch07_read`; save (READ) | 7 (+2) |
| 13 | He's still out there | 0 | the shuttle window | CS7-16 `ch07_stinger` | 2 |

Six encounters on the critical path, four optional. Party level on the critical path: 19 at the start, 22 at the end.

**Flag spine.** Gating lives only in entity and exit conditions, so `__slime.warp` and `setFlag` can jump a test to any
scene.

```
TITLE or ch06 -nextChapter-> ch07_start: state.chapter = 7, ch7Started, vars.ch07SaveBase, party heal
ch07_field  ch07_meanwhile -> ch07_void -> ch07_first_drone -> ch07_termsOn (TERMS replaces RIFF for Lucky)
  -> save (ch07_discJoke) -> ch07_cartridge (+3 clauses) -> first bridge -> ch07_list (tab_guitar)
  -> ch07_neck, ch07_hubcap (either order) -> ch07_solder -> ch07_welding (Sticky off, Shannon on) -> armory exit
ch07_armory door -> ch07_cyanToggle -> strings -> ch07_vault -> ch07_loss_prevention -> ch07_pickups
ch07_field  all four parts -> ch07_four_notes -> ch07_ready -> ch07_repo_mech -> ch07_guitarBorn (Sticky back)
ch07_shuttle  ch07_onboarding -> ch07_readIt (READ) -> save -> ch07_stinger -> ch7Complete -> ch08_start
Side flags (never gate the spine): cleared_<id>, ch07_lost_toaster, _table, _booth, _hydrant, ch07_lostDone, ch07_catFine,
ch07_sceneStudy, ch07_copDown, cop7, mike5, ch07_bird, ch07_neighbor, ch07_linerNotes, ch07_firstNo.
```

## Maps

All maps use the ARCHITECTURE section 4 format. Coordinates are left to the build and the playthrough test reads them
from the data. Every map has `"encounters": { "rate": 0, "pool": [] }` and a `next` line at every step of the critical
path.

| id | Name | W x H | Tileset | Exits | Save |
|---|---|---|---|---|---|
| `ch07_field` | The debris field | 48x30 | `space` | W -> lane; E -> armory; N -> shuttle, at the end | the pod |
| `ch07_lane` | Orbital Route 4, some of it | 24x14 | `space` | E -> field | no |
| `ch07_drift` | Lost and found | 32x24 | `space` | N -> field | no |
| `ch07_armory` | The shattered armory | 24x32 | `space`, new armory tiles | W -> field; N -> vault | halfway |
| `ch07_vault` | The vault | 16x14 | the same | S -> armory | no |
| `ch07_shuttle` | The committee shuttle | 20x14 | `interiors` | S -> field, until the stinger | the galley |

- **`ch07_field`** is six rocks in black with gaps between them. The middle one is Chapter 6's asteroid with the couch,
  the pod on its tether and Sticky's forge: an anvil that is a road sign, and a plasma jet from the pod. Shannon is in
  the pod's door, smoking, with the radio on. Little Guy is in the cup holder. Letters from Disc 1 drift through very
  slowly, one at a time: half of a KRAAANG, a THUD, two Zs. Nobody remarks on them.
- **`ch07_lane`** is a strip of road with a lane stripe, a closed exit sign and the hubcap. There is no van in it.
- **`ch07_drift`** is where the small things ended up. Four of them can be reached.
- **`ch07_armory`** is a Vanguard building with no outside. Racks, half a floor, inspection stickers. Rooms hang apart
  and clauses join them.
- **`ch07_shuttle`** is an office with an engine: a corkboard, a whiteboard with an agenda, eight folding chairs, a
  galley.

## TERMS & CONDITIONS

The chapter's verb. It is one system with two uses.

### The bank

A **clause** is a phrase of Vanguard fine print that the band has actually read somewhere. It has a word count, and the
word count is every other number. The bank is a page on the pause menu, TERMS, from the first drone on.

- **Breath cost:** half the words, rounded up. **Power:** 50, plus 12 a word. **Bridge:** two rows of letters, two
  letters to a tile, so a quarter of the letters, rounded up.

| Clause | Words | Breath | POW | Tiles | Where it is read |
|---|---|---|---|---|---|
| VOID WHERE PROHIBITED BY LAW | 5 | 3 | 110 | 7 | the first drone |
| ALL RIGHTS RESERVED | 3 | 2 | 86 | 5 | the cartridge |
| NOT FOR RESALE | 3 | 2 | 86 | 4 | the cartridge |
| ANY RESEMBLANCE TO REAL PERSONS, LIVING OR DEAD, IS PURELY COINCIDENTAL | 11 | 6 | 182 | 18 | the cartridge |
| LIABLE FOR ALL DAMAGES | 4 | 2 | 98 | 6 | the Pothole Invoice, which everybody has |
| OBJECTS ARE CLOSER THAN THEY APPEAR | 6 | 3 | 122 | 9 | the lane, a mirror |
| OTHER RESTRICTIONS MAY APPLY | 4 | 2 | 98 | 7 | the armory door |

The last tile of the longest one is two tiles past the edge of the screen. It is the longest clause in the bank and it
hits hardest. The player has to walk to read it.

**Optional clauses** each have a small kicker, printed under the clause. They are what a long memory is worth.

| Clause | Words | Source | Kicker |
|---|---|---|---|
| PROOF OF PAYMENT REQUIRED | 4 | PAST DUE: the Fare Citation | takes one buff off |
| VIOLATORS WILL BE TOWED | 4 | PAST DUE: `flags.tollClipped` | bottom of the SETLIST |
| SUBJECT TO LATE FEES | 4 | PAST DUE: the Library Late Fee | TEMPO DOWN, 2 rounds |
| DISTURBING THE PEACE | 3 | PAST DUE: the Noise Complaint | +10 Punk |
| DO NOT IMMERSE IN WATER | 5 | LOST AND FOUND: the toaster | SLIMED |
| MAXIMUM LOAD 138 POUNDS | 4 | LOST AND FOUND: the Folding Table | 30% DAZED |
| EXACT CHANGE ONLY | 3 | LOST AND FOUND: the Toll Booth | ignores DEF |
| NO PARKING WITHIN TEN FEET | 5 | LOST AND FOUND: the hydrant | STUCK, 1 turn |

### In a fight

- With no guitar the second row of Lucky's window reads **TERMS** where RIFF was. Nobody else's RIFF changes.
- TERMS opens the bank. Confirm adds a clause to the line at the top of the panel, in pink, with its Breath and power
  counting up. SHOUT throws it. Cancel takes the last clause back. A line holds two clauses, joined by AND. The word
  NOTWITHSTANDING, found in the armory, makes it three.
- What is shouted solidifies: a jagged neon pink block with the words on it, one target, NOISE. It lands on the stage
  and stays there until the fight ends, behind everybody.
- **Breath** sits beside Lucky's AMP. It starts full at 10, plus 1 for each VOICE node owned, and 3 come back at the
  start of each of Lucky's turns. VOICE riffs (Banter, Hum and the rest) are in the TERMS panel and run on it now.
  Each VOICE node adds 2 ATK to all of it while the slot is empty.
- SLIME riffs are in the TERMS panel too, on AMP, because they are not a guitar. GUITAR riffs are listed gray: "No
  guitar." A player who put every jammy in GUITAR still has the best weapon in the room.
- **Accepted.** The salvage swarm is lawyers all the way down. A clause used on it a second time in one fight is
  stamped ACCEPTED: its words count for nothing, and if nothing else is in the line another Salvage Bit arrives. Only
  the boss fight has this rule. Everywhere else the player can shout the same thing all day.
- When the guitar is back, RIFF is back, and TERMS stays as its first entry.

### On the map

- With no guitar, Lucky's field verb at a marked edge is **[Shout]**. The bank opens with each clause's length in
  tiles beside it. The block leaves Lucky's mouth, lands in the gap a letter at a time, and stays there for the rest of
  the game.
- Two pink chevrons sit at each end of what is still open and point the way a clause would go. When Lucky stands at one and
  faces it, SHOUT is over their head. NEXT names the walk to the next edge, and its arrow is on that edge.
- A clause on solid ground is scenery, and it is dimmer than a bridge.
- All gaps run east and west, so the text can be read while it is walked on.
- A clause that is too short is a pier. Walk out to the end and shout another one from there. Extra length breaks off at
  the far side and floats away.
- The map uses the same Breath. It comes back one point a second while Lucky stands still, and the clock is the only
  cost, so nobody can be stuck. `field.test` proves every gap can be crossed with the smallest bank.
- Salvage drones that roam a gap turn around at a block. A block in the right place is a wall.
- When the guitar comes back the verb stays.

## Cutscenes

Format: numbered steps, EventRunner commands in short form. `say X` is `{"say": ..., "who": X}`. Portraits are named
where they are not the default. `tip` is the beige onboarding window. Bajonka does regular dog stuff where the player
can see it and nothing else. Nobody asks her a question.

### CS7-01 `ch07_start`, the newsreel (chapter entry) Toon 0

Black and white, a flicker, a hair in the gate, a brass band played by nobody. Footage is the player's own Disc 1 in
grayscale: the shipped maps and sprites, no new art. Cards alternate with it. Lucky's replies come from off the picture.

1. `set` `state.chapter = 7`, `flags.ch7Started`, `vars.ch07SaveBase`. `party heal`.
2. Card: "A VANGUARD NEWSREEL."
3. Card: "SLIME MONSTERS FROM OUTER SPACE". `say lucky` "They got the name right." *(new)*
4. Footage: the pothole. Card: "THEY CAME FROM THE SKY!" `say lucky` "First off, we are all slime. Second, yeah."
   *(new)*
5. Card: "TO LOWER YOUR PROPERTY VALUES!" `say phoenix` "My brain thinks we were renting." *(new)*
6. Two cards from the save, the first two that apply, in this order:
   - `flags.tollClipped`: the booth. "THEY ATTACKED A PUBLIC SERVANT!" "It was a gate." *(new)*
   - `inventory.has('fare_citation')`: the light rail. "THEY RODE FREE!" "I took the ticket." *(new)*
   - `inventory.has('library_late_fee')`: the stacks. "THEY HATE BOOKS!" "I still have the book." *(new)*
   - always: the barn. "THEY RUINED A HARVEST!" "We were invited." *(new)*
   - always: the mansion. "THEY ATE THE RICH!" "We did not eat anybody." *(new)*
7. Footage: the roof. Card: "THEY DESTROYED MINNESOTA!" A beat. `say lucky portrait:lucky_rage` "That was you." *(new)*
8. Card: "DAMAGE THIS QUARTER:" and the real number, `vars.ch06_dealt`. `say diego` "Whoa. That's a good quarter, man."
   *(new)*
9. Card: "REPORT ANY PERSON WHO IS PINK." The film burns through. White, then black, then stars.

### CS7-02 `ch07_meanwhile` Toon 1

1. `card` CHAPTER 7, THE LUTHIER OF DEBRIS.
2. `card` MEANWHILE, IN THE DEBRIS FIELD. `say lucky` "Meanwhile what? There's nothing else. We're it." *(new, brief)*
3. The rock. The couch, the pod, five of them and a dog with a bone. Lucky stands at the front, where a frontperson
   stands. There is no crowd and nothing in their hands. `wait 1500`.
4. `say lucky` "Okay. We're finding Laserstein." *(new)*
5. `say shannon` "You said 'we're finding Laserstein.' That's a line. Now block the scene." *(new, brief)*
6. Lucky looks left, then right. `say lucky` "Which way is he?" *(new)* `say shannon` "That's a good first question. You
   should have asked it before the line." *(new)*
7. Sticky is behind them, violently welding the hood of something to a pole. `say sticky` "WHIRRR." It falls off. `say
   phoenix` "My brain thinks he's trying to make you one." *(new)* Lucky does not say anything. `music` `ch07_field`.
8. Control, for as long as it takes to walk three tiles.

### CS7-03 `ch07_void` Toon 2

1. A Vanguard drone comes over the edge of the rock with its light on them. It reads out: "UNREGISTERED PROPERTY.
   REMAIN WHERE YOU WERE LEFT." *(new)*
2. `insert` the EQUIP row: INSTRUMENT: `—`. Lucky's hands make the shape of a chord on nothing.
3. The side of the drone, close. Small type. Three eyes read it, left to right.
4. Lucky inhales for two full seconds. `sprite player lucky_inhale`.
5. `say lucky portrait:lucky_scream` "VOID WHERE PROHIBITED BY LAW!" The balloon does not close. The letters go solid one
   after another, neon pink, jagged, and the whole block swings around and swats the drone out of the air. `word`
   KRONK.
6. The block lands on the rock and stays there. Everybody looks at it. Diego knocks on it. `say diego` "That's load
   bearing, man." *(new)*
7. `say phoenix portrait:phoenix_melting` "My brain thinks you hit it with the warranty." *(new)*
8. The drone gets up. It has brought two more. `battle ch07_first_drone`. In it `tip` "No guitar. TERMS is where RIFF was.
   More words hit harder and cost more Breath." *(new)*
9. After: `set flags.ch07_termsOn`. `say shannon` "Now that was projection." *(new)* NEXT: "Save at the pod."

**The first save.** `ch07_discJoke`, once, on the first clipboard. The rows read DISC 2. `say lucky` "Where's disc one?"
`say phoenix` "My brain thinks it was in the van." *(new, brief, both)*

### CS7-04 `ch07_cartridge` Toon 1

1. A gray card turns slowly in the dark at the edge of the next rock. The front: PLEASE TURN THE CARTRIDGE OVER.
2. `say lucky` "Fine." *(new)* They turn it over. `insert` `obj_cartridge_back`: three lines of fine print.
3. The clauses go in one at a time: "ALL RIGHTS RESERVED." "NOT FOR RESALE." "ANY RESEMBLANCE TO REAL PERSONS, LIVING OR
   DEAD, IS PURELY COINCIDENTAL." *(all brief)*
4. Lucky reads the last one again. The camera waits through both. `say lucky` "Sure." *(brief)*
5. `say phoenix` "My brain thinks there's more of that in your bag. My brain thinks you've been collecting it." *(new)*
   The Pothole Invoice and every citation the save holds go into the bank, one line each, stamped PAST DUE.
6. `tip` "Face a gap and SHOUT. Longer clauses are longer bridges. They stay where they land." *(new)*

### CS7-05 `ch07_list` Toon 1

1. Sticky holds up a drawing. It is a guitar as a robot with bread for a hand would draw it, with four arrows.
2. `insert` `obj_parts_list`: OSMIUM NECK. PLASMA STRINGS. LASER PICKUPS. And a circle, with nothing written by it.
3. `say diego` "What's the circle, man?" *(new)* `say sticky` "CLANK." Phoenix looks at the drawing and then out at the
   lane, where something round is catching the light. The camera goes north to a light that blinks in four, and along the
   gap to the rock in the east, which is the way to it. They push their glasses up. `say phoenix` "My brain thinks we'll
   know it when we see it." *(new)*
4. `give tab_guitar`. The tab: THE GUITAR. NEXT: "Four parts. The neck and the circle are out here."

### CS7-06 `ch07_neck` Toon 1

1. An Osmium Unit, the drum machine from the apartment door, crushed to a bar the length of an arm. One light on it
   still blinks in four.
2. `say sticky` "CLANK." He covers the light with two fingers until it stops. Then he picks it up. `give osmium_neck`.
3. Two Tow Drones want it. `battle ch07_tow`.

### CS7-07 `ch07_hubcap` Toon 0

The lane. No music here, from the edge of the map in.

1. A strip of road, a lane stripe and one hubcap, rusted, lying on its face. The mirror is beside it, unbroken: OBJECTS
   ARE CLOSER THAN THEY APPEAR.
2. The band stops at the end of the stripe. `wait 2500`. Nobody says it.
3. Lucky picks it up and wipes it on their shirt. It does not get cleaner. `give hubcap`.
4. `say diego` "I left a burrito in there." *(new)* `wait 1200`. `say phoenix` "My brain thinks we know." *(new)*
5. The van keys are still in the bag. Looking at them after this: "They fit something." *(new)*

### CS7-08 `ch07_solder` Toon 1

1. The forge. Sticky takes the neck and the hubcap and lays them down very carefully. Then he turns around, points at
   Phoenix's synth, and holds up a circuit board the size of a cracker.
2. `say phoenix` "My brain thinks he wants to open it." *(new)* Smoke. `say phoenix` "My brain thinks he opened it."
   *(new)*
3. The board page opens, guided. Two transistors and a pot. The player puts them in and presses SOLDER on the beat of
   his hammer. It works or it is a little ugly, and it works. `give` the first pedal: FUZZ.
4. Phoenix plays one note through it. It sounds like a bee in a tin. `say phoenix` "My brain thinks it's broken in the
   right place." *(new)*
5. `say diego` "Brian's cost two grand, man." *(new)* `say lucky` "This one works." *(new)*
6. WELD opens: the synth goes to Mark I, on the house. `tip` "WELD is on the clipboard while Sticky is here. It takes
   SCRAP." *(new)*
7. Sticky turns the jet up and pulls down a visor he did not have before. He is not going anywhere. `say shannon` "He's
   working. You're a body short." *(new)* She stubs out the cigarette on a rock, looks at it, and lights another one.
   `say shannon` "I'll read in." *(new)* `leave sticky`, `join shannon`. `set flags.ch07_welding`.

### CS7-09 `ch07_door` Toon 1

1. The armory's front door, with no wall on either side of it. A panel: "PLEASE PRESENT A PROFESSIONAL." Under it, in
   small type: OTHER RESTRICTIONS MAY APPLY. Walking around it does not work. "The door has a policy." *(new)*
2. Lucky presents themselves. "NO." Diego. "NO." Shannon: "NO LONGER." `say shannon` "That's fair." *(new)*
3. Everyone looks at Phoenix. `say phoenix portrait:phoenix_melting` "My brain doesn't want to." *(new)*
4. `say lucky` "You don't have to." *(new)* `wait 1000`. `say phoenix` "My brain thinks one minute. My brain thinks you
   count." *(new)*
5. The glasses come off and go in Lucky's hand. `sprite phoenix phoenix_cyan`. `say phoenix portrait:phoenix_cyan` "Good
   afternoon. We're here for the walkthrough." *(new)* The door opens: "WELCOME BACK. YOU HAVE 14 UNREAD." *(new)*
6. `say lucky` "Fifty-eight. Fifty-nine." *(new)* They hold out the glasses. Phoenix looks at them for a second too long.
   They put them on. `say phoenix` "My brain thinks that was forty." *(new)* `say lucky` "I count fast." *(new)*
7. `set flags.ch07_cyanToggle`. `tip` "CYAN is in Phoenix's RIFF list. Press it again to stop." *(new)*

Inside the armory any door with a panel opens for a Cyan Phoenix: a [Be professional] prompt that puts it on, opens the
door and takes it off. No line repeats. This is the end of part one.

### CS7-10 `ch07_vault` Toon 2

1. The vault. Six laser bombs in a rack, each with a tag: HANDLE WITH CARE. In front of them a suit of armor, eight feet
   tall, with a badge and nobody in it.
2. `say suit` "Did you find everything you were looking for?" *(new)* `say lucky` "Those." *(new)* `say suit` "Do you
   have a receipt?" *(new)*
3. Lucky looks in the bag. They hold up the Pothole Invoice. `say suit` "That is not a receipt." *(new)* `battle
   ch07_loss_prevention`.
4. After. `give laser_pickups`. Diego carries them at arm's length. `say diego` "Everybody be chill. I mean it this time,
   man." *(new)*

### CS7-11 `ch07_four_notes` Toon 1

1. The forge, all four parts on the anvil. Sticky does not look up. Sparks. There is nothing for anybody to do.
2. Phoenix sits on the couch with the synth on their knees and presses a key. Then another one. Four notes. It is not a
   bassline. `music` out. The four notes, dry.
3. They play them again, to see. `wait 2000`.
4. `say diego` "That's a song, man." *(brief)*
5. `say phoenix` "My brain thinks it's a mistake." *(brief)* They keep playing.
6. Diego finds one note under it and stays there. Sticky's hammer is in thirteen and somehow it fits. Shannon does not
   give a note. Four times around, about forty seconds, and the player can walk about in it.
7. It stops after the fourth note, every time, where a fifth one should be. Phoenix's hand goes to it and comes back.
   `say phoenix` "My brain thinks that's all there is." *(new)*
8. The lyric sheet opens here, `{"lyric": 7}`, with Lucky's three lines (**Lucky's answers**, 3). `give` node
   `four_notes`, no toast.
9. NEXT: "Ask Sticky if it's done." Talking to him is the point of no return, and he says so: "WHIRR. CLANK." with the
   choice [Is it done?] / [Not yet].

### CS7-12 `ch07_repo` Toon 2

1. `say lucky` "Is it done?" *(new)* `say sticky` "CLANK." He holds up one hand, all five fingers: five more minutes.
2. The rock shakes. A walker steps over the horizon, which is close. On its hull: VANGUARD PROPERTY: FORMER PLANET.
   *(brief)* Around its legs, a cloud of small machines picking things up.
3. `say repo_mech` "THIS IS A FORMER PLANET. ALL REMAINING PIECES ARE PROPERTY OF THE VANGUARD." *(new)* It points a claw
   at the couch, then the pod, then Diego.
4. `say diego` "I'm a piece?" *(new)*
5. It points at what is on the anvil. "ITEM: ONE GUITAR, PARTIAL." *(new)* Sticky does not stop. `say sticky` "WHIRRR."
6. `say shannon` "You're on. And you have no props." *(new)* `say lucky portrait:lucky_scream` "I have the paperwork."
   *(new)* `battle ch07_repo_mech`.

### CS7-13 `ch07_guitar` Toon 2

1. The walker is lying across two rocks. The word that did it, WRAAANG, is lying across the walker, and it stays there.
2. `insert` `obj_hubcap_guitar`, turning slowly, lit like a new car. It is a hubcap on a pole. One of the strings is on
   fire. `wait 2500`.
3. `say phoenix` "My brain thinks it's..." *(new)* `wait 1000`. `say diego` "It's so ugly, man." *(new)*
4. `say lucky` "It's perfect." *(new)* They mean it. Lucky's color goes back to pastel.
5. Lucky turns to Sticky. Nobody has a line. Sticky holds out his fist. Lucky's sticks to it. "CLANK."
6. `join sticky`. Shannon steps back to the pod: "I was only reading in." *(new)*
7. Lights come down from the north, very evenly. A shuttle docks with the rock, signals, waits, and signals again.

### CS7-14 `ch07_onboarding` Toon 1

1. The shuttle's door opens. The Promoter, in a collar, with a clipboard. `say lucky` "Are you rescuing us?" *(new)*
2. `say promoter` "This isn't a rescue. It's an onboarding." *(new, brief)*
3. Inside. A committee of two and six empty chairs. On the galley counter there is a tray under plastic wrap, with a
   card: SANDWICHES. FOR SIGNATORIES.
4. The band looks at the sandwiches. Diego's stomach is a `word`, small. Lucky looks at Phoenix, then Diego, then
   Sticky, who does not eat. Bajonka is sitting very straight.
5. `say promoter` "Section 4A remains open." *(new)* The clipboard comes out, the same one. There is a dent in it, from
   a dock in the Potato Belt.
6. Everything stops. Lucky's hand goes up, the way it did in Chapter 2. The player has the choice: [Slap it] (gray:
   "They're hungry." *(new)*) / [Sign it] (gray: "Not again." *(new)*) / [Read it].

### CS7-15 `ch07_read` Toon 1

1. Lucky takes it and sits down on the floor. They start at page one.
2. The player turns the pages. There are nine, and each is one short screen that can be read. They are written to be
   worth it: definitions ("'BAND' MEANS THE BAND"), chairs, a snack policy, minutes. The clock on the wall jumps ahead at
   each turn. Behind Lucky people sit, then lie down, then sleep. Shannon stays up and smokes.
3. **Section 4A.** "THE UNDERSIGNED JOINS THE VANGUARD RESISTANCE COMMITTEE. THE COMMITTEE IS NOT RESPONSIBLE FOR ANYTHING
   THE UNDERSIGNED HAS PREVIOUSLY SIGNED WITHOUT READING." *(new)* Lucky takes the waiver from Chapter 3 out of the bag
   and puts it beside the page. Its 4A is blank. They look at both for a while.
4. **Page nine**, an appendix nobody was supposed to get to: a list of transponders the Committee tracks. PRIVATE YACHT,
   REGISTERED TO L. LASERSTEIN. LAST PING: PLANET CALIFORNIA. *(new)*
5. `say lucky` "...You knew where he was." *(new)* `say promoter` "It is in the documents. Nobody has ever reached the
   appendix." *(new)*
6. Lucky goes back to 4A, crosses out one word, writes two above it and initials it. `insert` the page: THE UNDERSIGNED
   ~~JOINS~~ KNOWS ABOUT THE VANGUARD RESISTANCE COMMITTEE. *(new)*
7. `say shannon` "You read it this time." *(brief)* `say lucky` "It was long." *(new)*
8. `say promoter` "That is... in order. There is a signing bonus of forty dollars." `money +40`. "And an onboarding fee."
   `money -40`. *(new, both)* The chapter ends broke. The sandwiches are free. The band eats them, off to one side.
9. `set flags.ch07_readIt`. Bajonka puts her own clipboard down beside the first one. Regular dog stuff: she carried it
   over in her mouth. The prompt has a new row. NEXT: "Initial something you've read."

### CS7-16 `ch07_stinger` Toon 0

1. The band photo: a white flash instead of a shutter. It is for a badge. NEW HIRES, taken by "A BADGE CAMERA, FOR A
   FILE."
2. The shuttle, dim. A sound under the engine, very low and very slow. `music` `ch07_dirge`.
3. The window. Debris goes past. All of it is going the same way, and it is not the way the shuttle is going.
4. `word` D, far off, the size of a fingernail. It drifts toward the others.
5. Diego has a hand on the glass and his eyes shut. `say diego` "Man... he's still out there." *(brief)*
6. `set flags.ch7Complete`. `save`. `nextChapter`.

## READ

From CS7-15, every clipboard Bajonka holds has a fourth option under DECLINE: **READ**. Its help line is ~~Lucky does
not read it.~~ *(brief)*, struck through.

It opens the band agreement as pages. They are the save's own: the three originals, a page for each save ("INITIALED.
NOT READ."), a page for each time BAJONKA was called, with the date and who was removed, and the LEDGER. The page count
is `vars.contractPages`. Left and right turn one page, up and
down turn ten, and confirm goes to the last one. The LEDGER and the RIDER are attachments and have no page number.

The last page is headed **RIDER**. This spec builds beats 2 to 4 of the Chapter 10 brief on it, from the first time the
player turns to it, in any chapter from here on (**Lucky's answers**, 1). It is optional and nothing points to it.

1. "MANAGEMENT REQUESTS THE HAND OF THE PARTY OF THE FIRST PART IN MARRIAGE."
2. `say lucky` "I can't marry a dog. I'm half human." A beige edge on the HUD. `say phoenix` "My brain thinks that is new
   information." `say diego` "Which half, man?" `wait 2200`. `say lucky` "...Dad's." `say phoenix` "My brain thinks your
   dad married a rainbow." *(brief, all)* Lucky has no answer. The edge fades when the box closes.
3. `blackout`. A pen. The page has a second line: ONE (1) NIGHT AS A LADY. She sneezes.
4. `set flags.ch07_firstNo`. Chapter 10 reads it.

## Battles

The figures are seeded fights on the built engine (`tests/battle.test.mjs`, "Chapter 7: what the fights cost"): the party of
the real Chapter 7 start save at the level each fight is met, starting equipment and no new nodes. FOUR NOTES, pedals,
clause kickers and Block the Scene are not used. They all help the player, so a real fight is a little kinder than the
numbers.

"Terms" is a player who shouts the longest clause they can pay for. "STRUM" is one who never opens a menu, heals or
shouts.

| Fight | Enemies | XP | SCRAP | NORMAL: HP cost, Terms / STRUM | Rounds |
|---|---|---|---|---|---|
| `ch07_first_drone` | three Salvage Drones | 35 | 2 | about 20% with Terms, on the built engine | 2 to 3 |
| `ch07_tow` | two Salvage Drones | 60 | 4 | about 30% with Terms, on the built engine | 2 |
| `ch07_racks` | a Claw and a Salvage Drone | 80 | 4 | 20% / 37% | 2 to 3 |
| `ch07_magnets` | a Magnet and two Salvage Drones | 80 | 4 | 15% / 38% | 2 to 3 |

Every case is won every time.

### `ch07_loss_prevention` LOSS PREVENTION

An empty suit of armor. `noFlee` ("It is between you and the exit. It is always between you and the exit." *(new)*).
170 XP, 8 SCRAP. Two Pat Downs (PHYS 60) a turn, and Bag Check (NOISE 60, everyone) every third round.

The one rule: **it is hard to hit.** Its SPD is 44, so an ordinary hit lands 55 times in 100. A Cyan Phoenix never
misses. It is where the toggle is worth its price for the first time, and My Brain Thinks says so before BRAIN locks:
"My brain thinks it only respects a tie." *(new)*

| Wins in 100 | EASY | NORMAL | HARD |
|---|---|---|---|
| Terms | 100 | 100 | 98 |
| STRUM | 100 | 83 | 48 |

On NORMAL, Terms costs 43% of the party's HP, in about four rounds. Neither row goes Cyan.

### `ch07_scene_study` SCENE STUDY (optional)

Three drones on three taped marks. They are borrowed and pull their punches: three quarters of a Salvage Drone's ATK.
Shannon does not fight. She blocks. The slip beside the SETLIST has three names on
it, in an order she picks from the save's seed: "DIEGO. PHOENIX. LUCKY."

- An enemy knocked out by the next name on the slip stays down. Knocked out by anybody else, it gets up at a third of its
  HP. `say shannon` "Back to one." *(new)*
- So the player has to hold back, set up and hand off. AUTO is off. Status damage belongs to whoever caused it. Punk 2's
  bounce belongs to whoever threw the word.
- If the next name on the slip is down, Shannon helps them up once, at a quarter: "You're on. Get up." *(new)*
- The third one down in order: `say shannon` "...That was a scene." *(new)* 90 XP and a jammy for everyone.
- It can be lost, and there is no game over: "We lost the light. Again?" *(new)*

### `ch07_repo_mech` BOSS: THE REPO-MECH & SALVAGE SWARM

Lucky, Phoenix, Diego and Shannon. Sticky is behind them at the forge and cannot be hit. `noFlee` ("It has a lien on the
exit." *(new)*). Punk starts at 2 and does not fall below it. The Repo-Mech, two Salvage Bits, and more on the way,
three at most. 400
XP, 0 SCRAP: there is nothing left of it but the word.

**Phase 1: the paperwork.**

- **The forge bar** sits where a stage's CROWD would, labeled HUBCAP. It fills by 11 at the end of every round, and by
  1.2 for every word of a clause that is not stamped. Long, new clauses are the way to finish the guitar. Sticky's
  hammer gets faster as it fills.
- **ACCEPTED**, as above. The first stamp is the lesson: `say repo_mech` "THE TERMS ARE ACCEPTABLE." *(new)* and `tip` "It
  accepts anything it has heard before. Say something new." *(new)*
- **The bank grows.** At the end of each round the walker reads out a notice of its own, and Lucky takes it: PROPERTY OF
  THE VANGUARD, AS IS, SUBJECT TO CHANGE WITHOUT NOTICE, NO REFUNDS, THIS OFFER HAS EXPIRED. They are kept after the
  fight.
- The walker stomps one member (PHYS 110), and every third round serves a notice on everybody (NOISE 60). Bits nip.
- It stops at 1 HP until the guitar is done. "It is an asset. It cannot be totaled. Only repossessed." *(new)*
- A round without a clause, from round 3: `say shannon` "Louder. They can't hear you in the back." *(new)*

**The guitar.** The bar is full. Everything stops. A sound like a church bell in a car wash. Sticky throws it, spinning,
over the SETLIST. The EQUIP row opens over the fight: INSTRUMENT: `—` becomes INSTRUMENT: HUBCAP GUITAR. The gray row in
Lucky's window goes pink, letter by letter, and it says RIFF.

**Phase 2: the first swing.** The turn is Lucky's. RIFF opens on one line: **GUITAR SWING**. It waits for as long as the
player does. POW 1400, always a crit, and the number is real: about 4,700 on NORMAL, the biggest so far. The first
swing ends it. The word is WRAAANG.

**Modeled,** at level 21 with the critical-path bank, wins in 100, then the share of HP it costs, then rounds.

| Player | EASY | NORMAL | HARD |
|---|---|---|---|
| Terms, always something new | 100, 23%, 5 | 100, 33%, 5 | 100, 42%, 5 |
| VOID WHERE PROHIBITED BY LAW, every turn | 100, 47%, 9 | 98, 71%, 9 | 88, 77%, 9 |
| STRUM only, no healing | 100, 71%, 10 | 88, 83%, 10 | 60, 84%, 10 |

The last row is a player ignoring the chapter. The second is a player who has not understood the rule, and it costs them
four rounds and most of their HP, which is how they find out.

Losing is an ordinary game over with its own card: REPOSSESSED. TRY AGAIN is the page or checkpoint before Sticky's [Is it done?].

Beating it teaches the cover **REPOSSESS**.

## Party and progression

| Where | XP | Running | Level |
|---|---|---|---|
| start, critical path | | 2,211 | 19 |
| the first drones, the tow | 95 | 2,306 | 19 |
| the armory, two fights | 160 | 2,466 | 20 (at 2,345) |
| Loss Prevention | 170 | 2,636 | 21 (at 2,615) |
| the Repo-Mech | 400 | 3,036 | 22 (at 2,900) |
| optional: SCENE STUDY 90, two fights in the drift 100, the cop 40 | 230 | 3,266 | 23 (at 3,200) |

825 on the critical path, as PROGRESSION has it.

**New for the band.** Tier 3 opens, at 3 jammies a node, and Phoenix's SYNTH branch opens with it, with tier 1.

- **Lucky.** TERMS & CONDITIONS and Breath, given. Tier 3: Plasma Strings, Laser Bomb; Boilerplate, Second Verse; Angry
  Cat, Coagulate. Boilerplate makes a line of three words or more hit every enemy at three fifths.
- **Phoenix.** CYAN is a row in RIFF: it turns the Chapter 5 stance on or off and does not use the turn, once a round. A
  Cyan Phoenix still never says "my brain thinks", and they are never Cyan outside a fight or a panel door. **FOUR
  NOTES**, given: 2 AMP, one note a turn, in order. Each note is worth 5% to the whole band's damage until the fight
  ends. After the fourth the row reads "That's all there is." Tier 1 of SYNTH: Arpeggio, Patch. Tier 3 of BASS and
  BRAIN as listed. BASS riffs are at three quarters, marked (transposed).
- **Diego.** Tier 3 as listed, with the TALK nodes Real Estate and Man.
- **Sticky.** Tier 3 as listed. **WELD**, given.
- **Shannon**, a guest at Lucky's level. STRUM is a slate, PHYS. **Block the Scene** (6 AMP): the player puts the whole
  band in any order for the next round, and the band goes first in it. **Projection** (4 AMP): NOISE, POW 130, HECKLED for three rounds, with a note
  from the Dome in it, aimed at the enemy this time: "Your posture is a lie!" *(new)* No equipment, no jammies.
- **Syncs.** Fine Print (Lucky and a Cyan Phoenix): one clause at no Breath that cannot be stamped, once a fight.
- **REPOSSESS** (Diego's, 5 AMP): takes an enemy's strongest buff and gives it to the band for three rounds. With no buff
  to take it is a POW 90 hit.

## SCRAP, WELD and the board

- **SCRAP** is a number on the pause menu under the money. 22 on the critical path, 16 more in LOST AND FOUND and optional
  fights. It is never charged for and never lost.
- **WELD** is a row on the clipboard whenever Sticky is in the party. It lists instruments. Mark I to Mark II costs 16
  SCRAP and this chapter goes no higher. The synth is Mark I from CS7-08 (ATK +17, NOISE). The Hubcap Guitar is born
  Mark I (ATK +17, HIGH). Mark II is +19 and a second sticker slot, and it comes in part two, with the Hubcap Guitar.
  Diego's Strat is welded in Chapter 8.
- **The board.** RIG is a board with three spaces for Lucky, Phoenix and Diego. Sticky's RIG stays chassis parts. A pedal
  is a blank and two or three parts, and the same parts always make the same pedal. The page shows what is in it, what it
  does and a name field that stays "?" until it has been played once.
- Parts in this chapter: four blanks, four transistors, four pots, three caps, three diodes, and one Old Transistor,
  which is in the Toll Booth's radio. That is enough to have three or four pedals built at once. A pedal can be
  desoldered for its parts at any time, so there is no wrong move.

The thirteen circuits are Lucky's. The recipes have Lucky's yes (**Lucky's answers**, 2). The numbers are tuned
in the build.

| Circuit | Parts | What it does |
|---|---|---|
| Boost | transistor, pot | ATK +3 |
| Crackly boost | transistor, cap | ATK +5. One riff in ten leaves its player OUT OF TUNE |
| Preamp | transistor, cap, pot | +6 AMP |
| Fuzz | transistor, transistor, pot | riffs +12%, 5% less likely to hit |
| Germanium fuzz | Old Transistor, transistor, pot | riffs +20% for the first three rounds, then +5%. It gets warm |
| Octave fuzz | diode, diode, transistor | riffs +8% and count as HIGH as well |
| Overdrive | diode, transistor, pot | riffs +8% |
| Transparent overdrive | diode, transistor, cap | riffs +8%. "You can't hear it." |
| Distortion | diode, diode, pot | crits +6 in 100 |
| Compressor | diode, cap, pot | every hit does its average |
| EQ | cap, pot, pot | STRUM is HIGH or LOW, whichever is better |
| Chorus | cap, cap, transistor | one riff in five lands a second time, at POW 40 |
| Vibrato | cap, cap, pot | one riff in five: TEMPO DOWN |
| anything else | | it works wrong: ATK +1, and a random one of the above, re-rolled every fight |

**Order.** Signal goes left to right. A boost directly before a fuzz, an overdrive or a distortion doubles the pedal
after it. The same boost after it is only itself. The menu shows both numbers and says nothing.

## Enemies

Stats are HP / ATK / DEF / SPD.

| id | Name | Size | Stats | Moves |
|---|---|---|---|---|
| `salvage_drone` | Salvage Drone | 32 | 480 / 50 / 15 / 17 | Grab (PHYS 70); Tag (PHYS 50, 30% STUCK). Weak: NOISE |
| `magnet` | Magnet | 32 | 480 / 52 / 20 / 12 | Pull (PHYS 95); Hum (NOISE 45, everyone). Weak: LOW. Resists PHYS |
| `claw` | Claw | 48 | 900 / 60 / 24 / 13 | Crush (PHYS 110); Sweep (PHYS 50, everyone). Weak: HIGH |
| `loss_prevention` | LOSS PREVENTION | 48 | 1400 / 42 / 18 / 44 | Pat Down (PHYS 60, twice); Bag Check. `boss` |
| `salvage_bit` | Salvage Bit | 32 | 260 / 44 / 14 / 18 | Nip (PHYS 60). `accepts` |
| `repo_mech` | THE REPO-MECH | 96 | 3200 / 46 / 20 / 9 | Stomp; Notice. `boss`, `accepts`, stops at 1 HP |
| `cop_rock` | A Rock | 32 | 900 / 52 / 22 / 8 | Roll (PHYS 80); Backup (ATK up) |

Scan lines, all *(new)*: "My brain thinks it has us down as furniture." / "My brain thinks it's just lonely." / "My brain
thinks it has never won anything." / "My brain thinks it only respects a tie." / "My brain thinks it agrees with
everything." / "My brain thinks it's here for the couch." / "My brain thinks rocks don't have a holster." `dog` lines:
Loss Prevention: "Is that a service animal?" The Repo-Mech: "ITEM: ONE DOG." Then it checks its list again. "NOT OURS."
Both *(new)*. The others have no voice.

## Items and money

- **Key items:** `tab_guitar`, `osmium_neck`, `plasma_strings`, `laser_pickups`, `hubcap` (all four go into the guitar),
  `cartridge_card`, `credit_ch07`, `tab_lost_and_found`, `tab_scene_study`.
- **Gear:** `hubcap_guitar` (Mark I, II), `salvaged_synth` (Mark I, II). No shop. No WEAR.
- **Drops:** half-ounces, coffee, jumper cables, parts.
- **Money.** $0, then $40, then $0.

## Sidequests

**LOST AND FOUND.** The tab comes with the first floating thing the player reaches. Four things from Disc 1 are in the
drift. Each is one choice, [Take it apart] for 4 SCRAP and a part, or [Read the label] for a clause. What is read stays
where it is. What is taken apart is gone. All four done: "Nobody lost them. Nobody was looking." *(new)*

A fifth thing is not one of the four and is not for SCRAP: Phoenix's amp from Room 4, one sticker, on the middle rock. Lucky: "Mine had
forty-one stickers. You'd think we'd see it." Phoenix: "My brain thinks it's hiding. Nine of them were political." *(new)* It goes in RIG
(`phoenix_amp`, `ch07_phoenixAmp`).

| Thing | What it says | Clause |
|---|---|---|
| the toaster | A tally on the side: the days the save has. "...It's still right." *(new)* | DO NOT IMMERSE IN WATER |
| the Folding Table | Warner's library card is still taped to it. | MAXIMUM LOAD 138 POUNDS |
| the Toll Booth | The gate is up. The radio is on, to nothing. | EXACT CHANGE ONLY |
| the hydrant | The flyer is still on it. | NO PARKING WITHIN TEN FEET |

- **ANSWERS TO 'NO.'** The flyer on the hydrant, whichever way the choice goes: LOST: CAT. ANSWERS TO 'NO.' Under it, the
  second hand. Under that, in the second hand again: STILL FINE. *(brief)* `ch07_catFine`. A save that never read the
  first flyer sees the same three lines and Lucky says nothing.
- Two drones guard the table and the booth, 50 XP each.

**SCENE STUDY.** Shannon, beside three marks taped on a rock, from CS7-08 until the boss. `say shannon` "I've been watching
you work. You hit things in whatever order they're standing. It's upsetting." *(new)* The fight is above.

**LINER NOTES.** `credit_ch07` is in the record crate: a sleeve with no record. "BASS: DALE NIXON. COURTESY OF NOBODY."
*(new)* A save without `credit_ch06` finds that page under it.

## The whole game, in this chapter

| Thread | Here |
|---|---|
| Newsreel | CS7-01, the first |
| Lyric sheet | CS7-11, with Lucky's three lines |
| Kurt's riff | the four notes are recorded as a stem of their own; the travel music starts in Chapter 8 |
| The zine | Issue 7: seven reviews, no gig, a letter from A CONCERNED REGULAR GUY about falling debris and resale |
| The longbox | cover 7, 128x192: Lucky swinging the hubcap guitar on a pink block of type, the walker behind |
| The band photo | NEW HIRES, by A BADGE CAMERA, FOR A FILE. Five of them, Shannon at the edge looking away, Bajonka sitting |
| Spot the cop | a rock with sunglasses, by the crate. "Hello, fellow debris." *(new)* [Leave it] / [Say something] starts the fight. `cop7` |
| Crate digging | a milk crate on a string: SONGS TO DRIFT TO, FIELD RECORDINGS: A FIELD, and the empty sleeve *(new)*. The keeper is the credit |
| Blue bird 1 | on the closed exit sign in the lane. It says one word: "SAD!" It is one of the comic's two |
| The neighbors | the pawn clerk, in his window, still attached to a bit of wall, still open. "I can do forty on the hubcap." *(new)* |
| The Mikes | Mike V takes the Committee's minutes. "Mike. The fifth. Let the record show it." *(new)* |
| Words stay | Disc 1's letters in the field; KRONK by the pod; WRAAANG on the walker, for good |
| The deposit | mail on the shuttle's corkboard, if `flags.ch06_depositDone`: DEPOSIT REFUND: $0.00 |
| The road | two exit signs in the lane, both closed, both the usual two |
| Ringing | after the boss |
| The shoulder, van talk, the merch table, the pit, a setlist | none: there is no Kurt, no van and no crowd |

## Fourth wall

The brief's four, in their places: MEANWHILE (CS7-02), DISC 2 (the first save), the back of the cartridge (CS7-04) and the
struck line on READ. The newsreel is Lucky arguing with cards, which is allowed until Chapter 11. Lucky does not speak to
the player.

## Audio

- **`ch07_newsreel`**: brass, tinny, one microphone.
- **`ch07_field`**: a pulse, a lot of space, and no guitar in it.
- **`ch07_armory`**: the field's pulse with Sticky's hammer missing.
- **`ch07_four_notes`**: the four notes alone, and as a stem that later songs can switch on.
- **`ch07_repo`**: a march with a hole where the guitar should be. In Phase 2 the hole is filled.
- **`ch07_dirge`**: Chapter 6's chord, slower and farther away.
- The lane has no music. New SFX: `inhale`, `clause_letter`, `clause_land`, `stamp_accepted`, `solder`, `hammer`,
  `hubcap_bell`, `page_turn`, `film_burn`, `badge_flash`.

## Content inventory

- **Map sprites:** `lucky_inhale`, `lucky_scream`, the clause blocks (drawn from the font, not a sheet), `sticky_weld`,
  `salvage_map`, `magnet_map`, `claw_map`, `suit_map`, `repo_mech_map`, `cop_rock`, `mike_v`, `pawn_window`, `blue_bird`,
  the shuttle from outside.
- **Gear layers:** `lucky__hubcap_guitar` and `lucky_battle__hubcap_guitar`, `phoenix__salvaged_synth` and its battle and
  Cyan sheets.
- **Battle sprites:** the seven enemies; `shannon_battle`; `lucky_battle` (inhale, shout, swing); `sticky_battle`
  (welding).
- **Portraits:** `lucky_scream`, `suit`, `repo_mech`, `mike_v`.
- **Objects:** the forge, the parts list, the four parts, the cartridge back, the lane, the mirror, the toaster, the
  hydrant, the crate, the panel door, the laser bombs, the clipboard with a dent, the sandwiches, the cover.
- **In hand already:** the pod, the tether, the toaster with its tally, the Toll Booth, the Folding Table, the Promoter
  with a clipboard, Shannon, `phoenix_cyan`, the asteroid tiles.
- **Data:** six maps, about ten script files, `npcs/ch07.json`, ten encounters, seven enemies, `scripts/ch07.js`,
  `src/data/terms.json`, `src/data/circuits.json`, a recipe in `battlefx.json` for every new move, `toon.strum.shannon`.
- Lucky has three eyes in every new drawing.

## Engine extensions required

| # | Extension | Where | Fallback |
|---|---|---|---|
| E7-1 | The word bank: clauses as data, words, Breath, power and length worked out in one pure module; `vars.terms` | `Terms.js`, `terms.json`, a TERMS page | none; it is the chapter |
| E7-2 | TERMS in a fight: a panel that builds a line, Breath on a member, the VOICE branch moved onto it, a riff list split by branch when the slot is empty | `BattleModel`, `ui/TermsPanel.js`, `BattleHUD` | a plain list of clauses, one a turn |
| E7-3 | Clause blocks on the battle stage | `BattleScene`, `battlefx` | a word at Punk 2 size |
| E7-4 | [Shout] on the map: gaps, piers, blocks that are floor and wall, kept in the save by map | `ExploreScene`, `Clause.js`, beside `Puddle.js` | each gap takes one named clause |
| E7-5 | `accepts` on an enemy; a stage bar fed by words; an instrument equipped in the middle of a fight | `BattleModel`, `scripts/ch07.js` | none needed; `setStageBar` exists |
| E7-6 | A stance the player can toggle; Fine Print; FOUR NOTES; Block the Scene; transposed riffs | `BattleModel`, `riffs.json` | Cyan only by script |
| E7-7 | `owner` on a knockout, for SCENE STUDY | `scripts/ch07.js` | cut the sidequest |
| E7-8 | SCRAP, parts, WELD and the board: a page, an order, circuits as data | `Weld.js`, `ui/WeldPage.js`, `circuits.json` | six circuits, no order |
| E7-9 | READ: the agreement as pages from the save | `Agreement.js`, `ui/AgreementPage.js`, `EventRunner` save prompt | the last three pages only |
| E7-10 | The newsreel: a grayscale pass over a shipped map, cards, film grain | `EventRunner` `newsreel`, `ui/Newsreel.js` | cards on black |
| E7-11 | A document the player turns the pages of (CS7-15) | shares E7-9 | `insert`s |
| E7-12 | A song stem switched on by a flag | `Audio` | a separate song |

`breath` and `scrap` are in the save format since the Foundations build and nothing has used them yet. The save stays
`version: 2`.

## Tests

- **Fast.** `data.test`: ids resolve; the comic's line and the brief's are present and exact; every clause's words, Breath,
  power and tiles follow from its text; no line from a Cyan Phoenix has "my brain thinks" in it; Bajonka has no line and
  nobody asks her one; nobody says the van is dead; all thirteen circuits have a recipe, no two the same; the clause
  letters fit the font. `battle.test`: Breath in and out; ACCEPTED; the forge bar; the swing; Cyan on and off; FOUR
  NOTES stops at four; SCENE STUDY in order and out of it; the tables above, again, on the real engine. `field.test`:
  every gap crossed with the smallest bank; Breath coming back; a pier; blocks surviving a save.
- **`tests/chapter7_engine.mjs`**, on the chapter's own maps: the TERMS panel, a block walked on end to end, the board,
  WELD, READ with 26 pages, the newsreel on three different saves.
- **`tests/chapter7.mjs`**, honest: `ch07_start.json` to the end with every canon line in order. It writes
  `ch08_start.json`.
- **`tests/chapter7_wrong.mjs`**, the twin: one clause all fight; the boss lost and retried; short piers; every Breath
  spent on a map; a wrong pedal; [Slap it]; READ to the rider; READ never used; a save with no citations and one with all
  four.
- `tests/chapters.mjs` gains the handoff into 7. Every earlier chapter's suites stay green.

## Build slices

**Part one, one pull request.** (1) E7-1 to E7-4, E7-10. (2) The newsreel, the field, the lane, the drift, to CS7-07. (3)
E7-8, the board, WELD, CS7-08, E7-6's Cyan and the door. (4) Its art, sound and tests. It ends at the armory door on TO BE
CONTINUED, as Chapters 3 to 5 did at their halves.

**Part two, one pull request.** (5) The armory, the vault, four notes, tier 3. (6) The boss and SCENE STUDY. (7) The
shuttle, READ, the stinger. (8) Art and sound, the zine, the cover, the photo. (9) The proof, `ch08_start.json`, Chapter
8's stub, the bible and the roadmap.

## Risks and cuts

**Risks.**

1. **It teaches a lot.** TERMS, bridges, SCRAP, WELD, the board, Cyan and READ in ninety minutes. They arrive one to a
   scene, in the order of the flow table, and only the first is needed to finish.
2. **The word panel could be slow.** A line is two presses and a SHOUT. The cursor remembers the last clause and the line
   shows its cost before it is paid.
3. **The boss can be brute-forced badly.** The second row of its table is on purpose.
4. **Nine pages of contract.** They are short, they are jokes, and the button can be held. The choice to read is the
   scene.
5. **The guitar is gone for an hour.** GUITAR nodes do nothing until the boss. The panel says so, and tier 3 gives VOICE
   and SLIME something to buy.

**Cuts, in order.** The first is cut first.

1. Two of the five pages of small talk in CS7-15.
2. `ch07_magnets`. Its XP moves to Loss Prevention.
3. The board's order rule, then seven of the thirteen circuits, which move to Chapter 8.
4. Blocks as walls for drones.
5. The panel doors after the first one.
6. The kickers on optional clauses.
7. `ch07_drift`, folded into the field's south edge.

**Never cut:** the scream; the block staying; the longest clause being too long for the screen; the hubcap with nobody
saying it; four notes; the forge bar; the guitar being ugly; the first swing; [Read it]; "You read it this time."; READ;
Diego at the window.

## Lucky's answers

1. **The rider.** It is on the last page from Chapter 7, unmarked. A player who turns to it gets Lucky's first no with
   it: "I can't marry a dog. I'm half human."
2. **The circuits.** The thirteen recipes are right as written.
3. **The lyric sheet.** Lucky's three lines, verbatim, to the prompt "Name the thing you made out of what broke." The
   page opens in CS7-11 and the player picks one:
   - "Monsters from the dirt!"
   - "I ate an omelet of glass!"
   - "Life is fucked, so do it fucked up!"

## Calls made in this spec

**Story and staging.**

1. **The newsreel comes before MEANWHILE.** MEANWHILE is still the first card of the story.
2. **Shannon takes Sticky's row.** He is welding when the party goes into the armory, and four rows is what the HUD
   holds. She steps out when he is back.
3. **The way to Planet California is in the appendix**, so reading it is what finds Laserstein. Nobody hands it over.
4. **Lucky does not join.** They cross out a word in section 4A and initial the rest.
5. **The committee pays forty and charges forty.**
6. **Cyan opens doors.** It is asked for, it is lent, and Lucky counts. Phoenix says when.
7. **There is no van in the lane.** The hubcap is by itself. Nobody says why.
8. **The walker lists Diego as a piece of Minnesota.** He was standing on it.
9. **Bajonka carries her own clipboard over in her mouth.** It is regular dog stuff.

**Systems.**

10. **Words are the only number.** Breath, power and length all come from the text.
11. **ACCEPTED is by clause, not by line**, so adding one word to an old line does not beat it, and it is only in the
    boss.
12. **SLIME riffs stay usable with no guitar.** "No RIFF" takes the guitar's.
13. **Breath on the map comes back by standing still.** Nobody can be stuck.
14. **Gaps run east and west only**, so that a bridge can be read.
15. **PAST DUE clauses come with kickers**, so a citation is worth something without being needed.
16. **REPOSSESS is Diego's.** The instrument that plays it has never been taken from him.
17. **The board belongs to Lucky, Phoenix and Diego.** Sticky is the one soldering.
18. **The swing's number is real** and it is enormous, instead of a scripted knockout.
19. **WELD stops at Mark II here.** PROGRESSION has four marks by Chapter 10.
20. **New names:** Salvage Drone, Salvage Bit, Magnet, Claw, Loss Prevention, Projection, NOTWITHSTANDING. None is a real
    person's.

## Defaults used

- The bible's sidequest open question 3 (sidequests are flyers, the log is TABS): LOST AND FOUND and SCENE STUDY are tabs.
- `docs/PROGRESSION.md` as written for Breath, tier 3, SYNTH, the marks, FOUR NOTES' shape, Fine Print and REPOSSESS.
- `docs/chapters/CH10_BRIEF.md` as written for READ and the rider, and Lucky's answer 1.
- The brief as written for the four fourth-wall gags, the cat, the parts list and the stinger.

## Bible and roadmap changes the build makes

- **Roadmap:** Chapter 7's status; the built columns for newsreels, the pedalboard, clauses, Kurt's riff, READ, Terms and
  Conditions; the ledger rows below; Chapter 8's stub.
- **Bible:** Lucky and section 4A; the appendix; the first newsreel, neighbor and bird; Mike V; the cop as a rock; cover 7.
- **`docs/chapters/CH07_BRIEF.md`:** Shannon in Sticky's place, the armory door, Loss Prevention, SCENE STUDY's rule.
- **`docs/PROGRESSION.md`:** clause numbers, the circuits table, SCRAP costs, Shannon's kit, FOUR NOTES' numbers.

## What later chapters read

| State | Written | Read |
|---|---|---|
| `flags.ch07_readIt`; READ | CS7-15 | every save after |
| `flags.ch07_firstNo` (optional) | the last page | Ch 10: the rider |
| `flags.ch7Complete`; the shuttle; Shannon aboard | the stinger | Ch 8 opens on it; she leaves at the end |
| `vars.terms` | the bank | Ch 8 on; Ch 12: NOT COINCIDENTAL, and the loans |
| `vars.clauses` | [Shout] | the field, if anybody goes back |
| `four_notes` and its stem | CS7-11 | Ch 8, the travel music; Ch 12, the fifth note, on a bass |
| `hubcap_guitar`, its mark | the boss; WELD | Ch 12: David carries it as it is |
| SCRAP, parts, boards | the chapter | Ch 8 to 12 |
| `flags.ch07_cyanToggle` | the door | every chapter Phoenix is in |
| REPOSSESS | the boss | the COVER slot |
| `flags.ch07_catFine`, `credit_ch07`, `flags.mike5`, `flags.cop7`, `flags.ch07_bird` | optional | their threads |
| $0 | CS7-15 | Ch 8 opens on it |
