# Chapter 5 Design: The Acoustic Embargo

The build document for Chapter 5. It is written from `docs/chapters/CH05_BRIEF.md`, the bible, the two comics
(`docs/comic-outlines/Issue 5 - Script Outline.txt` and `docs/comic-outlines/issue 6.txt`) and `docs/PROGRESSION.md`,
in the shape of `docs/DESIGN.md` and `docs/chapters/CH04_DESIGN.md`. Where this document and `docs/ARCHITECTURE.md`
disagree, ARCHITECTURE wins on how it is wired and this document wins on what the chapter is. Everything the chapter
needs that the engine does not have is listed once, under **Engine extensions required**, with a fallback.

Target: 85 to 100 minutes from CONTINUE on an end-of-Chapter-4 save to the coffee table sliding into the wall.
Estimated 84 minutes on the critical path and about 98 with everything optional. The roadmap says 1.5 hours. The
chapter is two comic issues, and it is built in two halves that split where the issues split: after the audit. Each
half is its own pull request.

Lines in quotes are verbatim from the comic unless tagged *(new)*. Lines tagged *(new, brief)* are the brief's own
lines. Everything tagged *(new)* can be improved. NEXT hints, choice labels, item text, by-laws, enemy lines and
system text are new whether or not they carry the tag. The comic calls Sticky "it". The game calls him "he" (bible,
decision 32).

## Pillars

1. **There is no music.** From the chapter card to the chord, no song plays. Not in the rooms, not in the fights, not
   after a win. A level-up is text. The player should notice the silence in the first minute and be sick of it by the
   last. The chord is the first music in ninety minutes.
2. **The room is listening, and it says so.** The meter is the word PANOPTICON, ten letters, on the engine that ran
   the Library's SHHHHHHHHH. It is one system in the field, in the fights and in Sticky's solo. The player learns it
   once.
3. **Everyone is fine except Lucky.** Diego has a dental plan. Sticky has bread. Phoenix has certainty, which is
   worse. The jokes are theirs and the chapter is Lucky's.
4. **Each fight belongs to whoever can fight that way.** Lucky cannot fight here. Phoenix wins with words. Sticky wins
   in silence. The band does not win together until RIFF comes back.
5. **Paperwork is the weapon and it fails.** The player does all of it, correctly. One stamp does not exist. What ends
   the embargo is the clock, and what ends Cyan is the noise.

## Scene-by-scene flow

Cutscene ids (CS5-nn) are script ids under `src/data/scripts/ch05_*.json`. Battle ids are keys in
`src/data/encounters.json` and `src/engine/battle/scripts/ch05.js`. Minutes are for a first-time reader.

**Part one: Day 14 (Issue 5).**

| # | Scene | Toon | Map | Cutscenes and battles | min |
|---|---|---|---|---|---|
| 1 | Halfway home | 1 | card, `ch05_apartment` | CS5-01 `ch05_start` (the card that is right; the shirt; the bread; the toaster; the microphone) | 5 |
| 2 | The workplace | 1 | `ch05_apartment` | free roam; the meter taught; the harvest: six tufts of fur; save | 6 |
| 3 | The Cold War | 1 to 2 | `ch05_apartment` | CS5-02 `ch05_cold_war` (the dossier; the lint; Shannon; "Biomass, Shannon.") | 3 |
| 4 | The Sanctuary | 2 | `ch05_hall`, `ch05_closet` | CS5-03 `ch05_sanctuary` (the splash); CS5-04 `ch05_hum` (Click; "Hmm-hmm..."; the grid) | 4 |
| 5 | The puddle | 3 | `ch05_closet`, `ch05_hall`, `ch05_apartment` | the puddle run; under the text box | 6 |
| 6 | The confession and the math | 3 | `ch05_apartment` | CS5-05 `ch05_confession`; CS5-06 `ch05_math` (142,876.43; cyan; the wrench) | 5 |
| 7 | **Boss 1** | 1 to 2 | the doorway | CS5-07 `ch05_knock`; **`ch05_the_audit`** (Phoenix solo) | 7 |
| 8 | The new Phoenix | 1 | `ch05_apartment` | CS5-08 `ch05_ticket_closed`; save | 2 |

**Part two: Days 21 to 30 (Issue 6).**

| # | Scene | Toon | Map | Cutscenes and battles | min |
|---|---|---|---|---|---|
| 9 | Sprint planning | 1 | `ch05_apartment` | CS5-09 `ch05_sprint` (the fridge door; the three verbs); free roam; TINKER; optional: NO. | 5 (+4) |
| 10 | The recycling | 1 | `ch05_stairs` | two on-map fights in chokepoints; optional: the flyers, the downstairs door, the boiler, LINER NOTES | 9 (+10) |
| 11 | The stand-up | 1 to 2 | `ch05_apartment` | CS5-10 `ch05_stand_up` (Day 29; the plate) | 4 |
| 12 | You use paperwork | 1 to 2 | `ch05_closet` | CS5-11 `ch05_weapon`; the paperwork scene; CS5-12 `ch05_time_to_file` | 8 |
| 13 | **Boss 2** | 3 | `ch05_apartment` | CS5-13 `ch05_mail_slot`; **`ch05_osmium_dozen`** (Sticky solo); the slap; the packing slip | 8 |
| 14 | Blind spot | 1 to 2 | `ch05_apartment` | CS5-14 `ch05_blind_spot` (Pete) | 3 |
| 15 | The final minute | 1 to 3 | `ch05_apartment` | CS5-15 `ch05_final_minute`; the chord, by hand; CS5-16 `ch05_aftermath` | 6 |
| 16 | Day 31 | 1 to 2 | `ch05_apartment` | CS5-17 `ch05_tilt`; save; title | 3 |

38 minutes for part one and 46 for part two. Five encounters: two scripted bosses, two on-map fights and one optional.
Party level on the critical path: 16 at the card, 17 on the stairs, 18 after the Dozen.

**Flag spine.** Gating lives only in entity and exit conditions, so `__slime.warp` and `setFlag` can jump a test to
any scene.

```
TITLE -CONTINUE (flags.ch4Complete)-> ch05_start: state.chapter = 5, ch5Started, vars.ch05SaveBase,
  EMBARGO: DAY 14 / 30, no song
ch05_apartment  ch05_meterTaught -> six tufts (vars.ch05_fur; the third runs ch05_cold_war -> ch05_coldWar)
  -> ch05_furDone -> the hall door
ch05_closet  ch05_sanctuary -> the toaster [Seat the catch] -> ch05_hum -> ch05_hummed
  EMBARGO: AUDIT PENDING; ch05_puddle (Lucky is a puddle)
ch05_hall -> ch05_apartment, the rug -> ch05_confession -> ch05_math -> cyan (Phoenix) -checkpoint-
  -> ch05_the_audit -> ch05_audited -> ch05_ticket_closed -save-> ch05_midpoint
ch05_start_two (the save's own onEnter)  EMBARGO: DAY 21 / 30 -> ch05_sprint -> ch05_loophole (silent riffs open)
ch05_stairs  two chokepoints -> the bins -> ch05_recycled -> back upstairs -> ch05_stand_up (DAY 29 / 30)
  -> ch05_plate -> ch05_closet: ch05_weapon -> paperwork -> ch05_filed (+formal_grievance)
  -checkpoint-> ch05_mail_slot -> ch05_osmium_dozen -> ch05_dozenDown (+packing_slip) -> ch05_blind_spot -> peteGone
  -> ch05_final_minute -> ch05_lifted (embargo off; -embargo_terms; +word krrrraaannnggggg) -> cyan off
  -> ch05_tilt -> ch5Complete -save-> ch06_start
Side flags (never gate the spine): cleared_<enemyId>, trig_<map>_<id>, ch05_saidNo, ch05_catSeen, ch05_downstairs,
noTabTaken (Chapter 1's), ch05_linerNotes, ch05_boilerDone, ch05_noiseComplaint, ch05_readPrecedent,
ch05_sawNotarize, ch05_slapped, ch05_underBox, ch05_tinkered, vars.ch05_anomalies, vars.ch05_scans.
```

Until part two is merged, `ch05_ticket_closed` ends on the save and TO BE CONTINUED, which is also the comic's last
caption. It does not set `ch5Complete`. A save made there has `ch05_midpoint` set, and part two picks it up.

## Maps

All maps use the ARCHITECTURE section 4 format. Coordinates are left to the build and the playthrough test reads them
from the data. Every map has `"music": null` until `flags.ch05_lifted`, `"encounters": { "rate": 0, "pool": [] }`, and
a `next` line that says something at every step of the critical path (the Chapter 4 lesson).

| id | Name | W x H | Tileset | Exits | Save |
|---|---|---|---|---|---|
| `ch05_apartment` | Phoenix's apartment (a copy) | 16x14 | `interiors` | W -> hall; S -> stairs (part two) | by the sofa |
| `ch05_hall` | The hallway | 16x14 | `interiors` | E -> apartment; W -> closet | no |
| `ch05_closet` | The Sanctuary | 16x14 | `interiors` | E -> hall | no (checkpoint when the grievance is filed) |
| `ch05_stairs` | The stairwell | 16x30 | `interiors` | N -> apartment; the downstairs door, puddle only | no |
| `ch05_downstairs` | Downstairs | 16x14 | `interiors` | the same door | no |

Four of the five are exactly one screen, so the camera does not move and the dialogue box always covers the same
floor: rows 10 to 13. The puddle run is built on that.

**`ch05_apartment`** is a copy, as Chapter 4's was, so the shipped maps and their tests are not touched. The scorch
marks, the fridge door on the floor and the crater are Chapter 4's sprites. New: the oversized coupon glowing on the
wall with its counter, the ceiling microphone (drawn on the `over` layer, one green light), Diego's amp used as an
ironing board, Shannon's armchair, and a door in the west wall to the hall. Three looks, by flag:

1. **Day 14.** Cables, twenty crushed espresso cups, toaster parts. Cables and cups are `creak` tiles.
2. **Day 21.** Cyan has started. The cups are bagged. The fridge door stands against the wall with a grid drawn on it:
   TO DO, DOING, DONE, DONE (PHOENIX). *(new)*
3. **Day 29.** "Deeply, unsettlingly clean." The blast crater shines. No cables, so no creak tiles.

**`ch05_hall`** is a strip of corridor with the dark drawn around it: a radiator, a shoe rack, a phone table, the
closet door at the end.

**`ch05_closet`** is the splash page, a cross-section: a lit box five tiles wide in a black screen. Egg cartons,
stolen couch cushions, patches of fur held up with crusted pink slime, one yellow bulb, one bucket. In part two, a
stack of phone books. The Sanctuary works: the meter does not run in here until the grid comes through the ceiling.

**`ch05_stairs`** is one tall map: our landing, a flight, the downstairs landing, a flight, and the bottom, with the
bins, the washing machines, the boiler door and the street door. The walls are papered with the cat's flyer. The
street door: "Residents are asked to thrive indoors." *(new)*

**`ch05_downstairs`** is a small neat room. A food bowl with NO on it. A wall of flyers, unposted. A hole in the
ceiling, and through it the bottom of the band's kitchen. Nobody home. Nothing here explains anything.

## The meter

The Library's meter (`src/engine/Noise.js`) with a new word and three additions. `"noise": { "word": "PANOPTICON",
"decay": 2, "counter": "ch05_anomalies", "creak": ["cable", "cups"], "onShush": "ch05_anomaly" }` on the apartment and
the stairs. The word is drawn along the top edge, letter by letter, in the microphone's green, then amber from the
seventh, then red.

**What costs what.**

| Action | Letters |
|---|---|
| Walking | 0, and the room puts one out every two seconds |
| Running | 1 every four tiles (as shipped) |
| A cable or a cup underfoot | 1 |
| A door | 1 |
| Ordinary talk | 0. Everybody whispers |
| An option with a cost | what it says beside it, in lit pips |
| Peeling a strip off the lint roller | 1 |
| [No.] / [no] | 4 / 1 |

**The tenth letter.** The microphone's light goes red. Everyone in the room holds still for a second and a quarter.
System text: ANOMALY REVIEWED. NOT MUSIC. *(new)* The letters drop to five and `vars.ch05_anomalies` goes up. The room
is not looking for noise. It is looking for music, which is why a dropped plate is fine and a hum is not. There is no
game over in the field. The third one, once a chapter, slides a paper under the door: `give noise_complaint`, a key
item, "$60. Payable to the building. The building is the Vanguard." *(new)* It is a PAST DUE citation. It cannot be
paid and it never leaves.

**In a fight** the word is the map's, as in the Library, and full is the shipped Shush under this map's name: everyone
SHUSHED for two rounds, Punk -25. The word reads ANOMALY.

## Lucky as a puddle

`flags.ch05_puddle` puts the player on `lucky_puddle`: two sunken eyes and a third, and a wobbly mouth, eight pixels
tall. All three eyes show.

- **Moves** at three quarters of a walk. No running, no followers, no meter: a puddle makes no sound.
- **Fits** anywhere there is a gap: under the closet door, the sofa, the radiator, the table, the armchair, the shoe
  rack. A gap tile is `low`, the tile kind the kitchen sequence made.
- **Cannot** fight, open, or pick up. Confirm on something that needs hands: "No hands." *(new)*
- **The grid.** `beams` on the map: red lines that sweep the floor, each with an axis, a range and a period. A gap
  tile hides Lucky. A line that crosses them on open floor prints UNCLASSIFIED LIQUID. *(new)* and puts them back
  under the last gap they were in. `vars.ch05_scans` counts. Nothing else happens.
- **Under the text box.** A dialogue box is a gap. While one is open, the grid does not scan rows 10 to 13. In the
  hall and the living room Diego and Phoenix are talking, in boxes that open and close by themselves while the player
  keeps moving (`live`, under Engine extensions). Some of the floor can only be crossed under a box. The first time
  Lucky is under one, a small line drawn above it: "It's nice under here." *(new, brief)*
- **After the audit** the puddle is a field verb, PUDDLE, Lucky's story node in SLIME. Confirm facing a gap always asks: [Pour]
  or [Leave it], or [Look] or [Pour] where there is something to look at. A tip says how to stand up. Confirm on open
  floor: Lucky stands back up, whatever is in front of them. In a gap there is no room to, and a tip says so. It opens the downstairs door and it gets Lucky under the furniture. In
  a fight it is a riff: 0 AMP, once a fight. Lucky sheds every status and cannot be hit until their next turn. It is
  silent.
- **Under Cyan's box.** On Day 21, standing under a box while Phoenix is the one speaking: `say phoenix` "Get out from
  under the interface, Lucky." *(new, brief)* Once.

## Cyan

PROGRESSION's stance, forced from CS5-06 to CS5-16 (`flags.cyan`). Damage +25%, hit 100%, crit 0, Punk gains halved,
BRAIN locked, no Syncs. The PUNK label turns beige. New sheets `phoenix_cyan` and `phoenix_cyan_battle` are not
recolors: no glasses, no sweat, a smooth outline, eyes that do not blink. Gear layers sit on them.

- Phoenix never says "my brain thinks" while Cyan. A data test holds it: no line from `phoenix` between CS5-06 and
  CS5-16 contains it.
- My Brain Thinks is gray: "Not required at this time." *(new)* So nothing in part two can be scanned, and the player
  loses the scan line they have had since the first hour.
- One new riff while Cyan: **Action Item** (4 AMP): one ally is NOTED, ATK x1.2, for three rounds. It is silent.

## Cutscenes

Format: numbered steps, EventRunner commands in short form. `say X` is `{"say": ..., "who": X}`. Portraits are named
where they are not the default. `tip` is the beige onboarding window. Bajonka acts on screen in CS5-02 and CS5-14 only
(Decided by Lucky, 1). "The voice" is the ceiling speaker, a new speaker record, `ceiling`, in the Dad family window
(the Vanguard's).

### CS5-01 `ch05_start` (chapter entry) Toon 1

1. `camera fade out`. `music` null. `set` `state.chapter = 5`, `flags.ch5Started`, `vars.ch05SaveBase`.
2. `card` CHAPTER 5, THE ACOUSTIC EMBARGO, pattern `linoleum`. No sound under it.
3. `teleport` `ch05_apartment`. `camera` on the coupon. `insert` `obj_voucher`: "RENT VOUCHER: VALID. ACOUSTIC
   ANOMALIES: 0." and under it "DAY 14 / 30."
4. `caption` "Day 14 of the Acoustic Embargo." `caption` "Halfway home."
5. `deadline` label EMBARGO, value DAY 14 / 30.
6. Pan to the amp. `sfx` a very small hiss. Diego is ironing a shirt he is wearing. `say diego` "The paradigm of data
   entry is truly a blessing, Lucky. The spreadsheets are just... digital fields. Waiting to be harvested by the
   mind."
7. He pulls on a tie. `say diego portrait:diego_peace` "Also, the dental plan covers psychic extractions. Very chill."
8. Pan to the kitchen. `caption` "Without music, some of us have found other ways to express the rhythm." Sticky, in
   an apron, braids: `sfx` whir-clank, whir-clank, squeak, on the 3 3 3 2 2. He holds up a challah. A drop of syrup
   lands beside it. His lights blink, satisfied.
9. Pan to the floor. Twenty espresso cups. Lucky, `lucky_rage`, shaking one pixel either way, every frame. `say lucky
   portrait:lucky_rage small:true` "Just gotta keep the hands busy. Idle hands play power chords. Power chords equal
   homelessness. Keep the hands busy."
10. `word` SKRRRCH at the toaster. Lucky stops dead. `camera pan` up to the microphone. `wait 1500`. It blinks green,
    once. Lucky sags. `tip` "The room is listening. Loud things light the word. Standing still puts it out." *(new)*
    `set flags.ch05_meterTaught`.
11. `say diego` "You should try baking, Lucky. It really aligns the chakras. Sticky says the yeast is screaming, but
    in a good way."
12. `say lucky portrait:lucky_smile` "I am so happy for you guys. I truly am."
13. `say lucky portrait:lucky_rage` "I love that you are thriving in the algorithm. I love that I am the only one
    whose soul is currently suffocating in a beige, synergistic void."
14. Diego pats Lucky on the head. `say diego` "See? Synergy. We're synergizing."
15. `say lucky small:true portrait:lucky_rage` "I'm going to eat this toaster."
16. The tally. Lucky scratches one more line into the toaster's side. `insert` `obj_toaster_tally`. `say lucky`
    "Fourteen." The coupon's counter: DAY 14. `wait 1200`. `say lucky` "...It's right." `say phoenix
    portrait:phoenix_tired` "My brain thinks that's worse." *(new, brief, all three)*
17. `give challah 1`. `set vars.ch05_fur 0`. Control. NEXT: "Collect dog fur. Six tufts. Quietly."

### The harvest (free roam) Toon 1

Six tufts of Bajonka's fur, on the rug and in the corners, by `pickup`, each one a strip off the lint roller. Two lie
beyond cables. Nobody helps. Anything the player looks at has a line:

- Diego: "I'm on break, man. They have those now." *(new)* Sticky: "WHIR-CLANK." The coupon, the microphone ("It is
  green. It has never been off." *(new)*), Phoenix on the sofa with a calculator: "My brain thinks sixteen more days.
  My brain thinks in hours." *(new)* The guitar case: "Two latches. Lucky knows what they sound like." *(new)*
- Shannon, in the armchair, lit cigarette: "Don't look at me. I'm resting. It's the first quiet I've had since the
  Navy." *(new)*
- Bajonka is the save point, by the sofa, in a black turtleneck, facing Pete: "She holds out the clipboard without
  looking away from him." *(new)*

The third tuft runs CS5-02. After the sixth, NEXT: "The closet, end of the hall."

### CS5-02 `ch05_cold_war` Toon 1 to 2

1. `caption` "At the floor level, the silence isn't a retreat. It's a theater of war." Bajonka, in the turtleneck,
   belly-crawls out from under the sofa and across the carpet, two pixels at a time (`bajonka_crawl`). `insert`
   `obj_thermal`: Pete through two small round lenses, crosshairs on him. He is sitting in the middle of the room. One
   claw slides a manila folder across the carpet. It stops in front of his paws.
2. `insert` `obj_dossier`: a red star, and the tab, "CLASSIFIED DOSSIER: SLEEPER AGENT P.E.T.E." Photographs, held by
   paperclips, of Pete beside people with lanyards.
3. Pete looks down at it. `anim pete lick`. He licks a piece of lint off the carpet beside it. He looks at the wall.
4. Bajonka turns and looks straight out of the screen (`anim bajonka look_out`). `wait 1500`. `say narrator` "She has
   never been this disappointed in a rug." *(new)*
5. Shannon crosses the middle of it with a mug and steps over the folder. `say shannon` "I gotta say, I am loving this
   acoustic embargo. Finally, I can hear myself think without that 13/8 metallic racket."
6. She stops. `say shannon` "Lucky, what are you doing?" `say lucky portrait:lucky_rage` "Harvesting."
7. `say shannon` "You're harvesting dog fur from the rug."
8. `say lucky portrait:lucky_rage` "Biomass, Shannon. It's all about the biomass. High tensile strength. Maximum sound
   dampening. You wouldn't understand. You aren't an artist."
9. `sfx` tape. `say lucky` "I have to go to my sanctuary now. The toaster needs me."
10. `say shannon` "Okay. Just don't bleed any of that pink stuff on the security deposit."
11. `set flags.ch05_coldWar`. The folder stays on the floor for the rest of the day. Nobody files it.

### CS5-03 `ch05_sanctuary` (`ch05_closet.onFirstEnter`) Toon 2

1. The cross-section, all at once, no pan. The bulb swings one pixel. The word is not drawn: nothing in here can be
   heard.
2. Lucky sits on the bucket with the toaster in their lap. `caption` "They took the noise." `caption` "And left me
   with nothing but the acoustics of my own failure."
3. `wait 1500`. Control, seated. Three things can be looked at (the cartons, the fur, the bulb) and one can be done:
   the toaster, [Seat the catch].

### CS5-04 `ch05_hum` Toon 1

1. `sfx` a click, small and exact. Lucky's color eases from magenta to pink over a second (`fieldStatus`).
2. Lucky wipes their forehead. Their eyes close, all three. **Two notes**, in Lucky's voice, over drawn notes that
   float to the ceiling: "Hmm-hmm..." They are the first two notes of the chapter. The player did not press anything.
3. The notes stop in the air. Three eyes open. `wait 1200`.
4. A red grid comes down through the ceiling, one line at a time.
5. Cut to `ch05_apartment`. Everything is fine. Then every piece of Vanguard gear goes red: the toaster on the
   counter, Diego's badge, the thermostat, the coupon.
6. The coupon: DAY 14 / 30, flickering to "ANOMALY DETECTED. AUDIT PENDING." `deadline` label EMBARGO, value AUDIT
   PENDING.
7. `say ceiling` "Acoustic Anomaly registered in Sector 4. A Vanguard Human Resources representative has been
   dispatched for a random compliance audit."
8. `say diego` "Ah. Bad vibes."
9. Cut to the closet door, from the hall. One drop of pastel comes under it, then the rest. `sprite player
   lucky_puddle`. `set flags.ch05_puddle`, `flags.ch05_hummed`. Control. `tip` "You fit under things. The red does not
   look there." *(new)*

### The puddle run (`ch05_hall`, then `ch05_apartment`) Toon 3

Two screens. The hall teaches gaps: radiator, shoe rack, phone table, three lines on a slow period. The last stretch
has no gap, and its only cover is the box. The living room is the same idea with the furniture. The talk, in `live`
boxes, never stops while the player is out there, because it is cover. It never starts over either: each room has its
own talk, and when that is said Phoenix counts out loud. All *(new)*:

In the hall:

- `diego` "It said random, man." / `phoenix` "My brain thinks it said Sector 4. We are Sector 4."
- `phoenix` "My brain thinks somebody made a sound." / `diego` "It was a nice sound." / `phoenix` "It was two sounds."
- `diego` "Should we stop talking?" / `phoenix` "My brain thinks we keep talking. It cannot see through talking." /
  `diego` "What do we talk about?" / `phoenix` "My brain thinks numbers."
- Then `phoenix` "My brain thinks that was red line number 4." Then 5, and on up.

In the living room:

- `diego` "Do we tidy up?" / `phoenix` "My brain thinks there is a crater." / `diego` "We could put the rug on it." /
  `phoenix` "My brain thinks the rug is the only thing we own that is quiet." / `diego` "I'd stand on it, man. If I was
  scared."
- Then `phoenix` "My brain thinks it has looked at the rug 4 times." Then 5, and on up.

The rug ends it, in the middle of the floor.

### CS5-05 `ch05_confession` Toon 3

1. The grid finishes its pass and goes up through the ceiling. The puddle pools on the rug.
2. `anim phoenix glasses_push`. `say phoenix portrait:phoenix_melting` "My brain thinks you hummed."
3. The puddle spreads toward Diego's shoes. `say lucky portrait:lucky_puddle` "I am a failure. I am a loud, useless
   void. I couldn't even fix the toaster without making it a musical performance."
4. Sticky walks over, whirring in thirteen, and sets a croissant in the middle of the puddle. It sinks. No sound.
5. `say lucky portrait:lucky_puddle` "Look at Sticky. An industrial robot covered in syrup, baking French pastry in
   total silence. Look at Diego! He has a 401k now! And I am just a puddle of contraband audio!"
6. `say phoenix portrait:phoenix_melting` "Lucky..." A crack runs down the glasses. `say phoenix` "Get up. My brain
   thinks... my brain thinks I am absolutely done with this."

### CS5-06 `ch05_math` Toon 2 to 3

1. `say phoenix portrait:phoenix_melting` "My brain thinks you don't understand the gravity of this hum, Lucky."
2. `insert` `obj_cup_math`: an espresso cup, filling with figures as they are said. `say phoenix` "If the Panopticon
   voids the coupon, the base rent reinstates at 4,500 credits. Plus the 18.5% algorithmic anomaly penalty..."
3. `say phoenix {shake}` "...Compounded hourly over 14 days, accounting for the Vanguard convenience tax, we instantly
   owe exactly 142,876.43 credits!" The number stays on screen in the money window, in red, until step 5.
4. The cup hits the wall. `word` a small CRASH. `say phoenix {shake}` "MY BRAIN THINKS WE ARE FINANCIALLY LIQUIDATED!"
5. White. Then cyan, edge to edge, three seconds, no sound. Diego covers his eyes. The puddle pulls back.
6. The glasses slide off and shatter: `sfx` glass, once. `sprite phoenix phoenix_cyan`. `set flags.cyan`.
7. `say diego` "Whoa. Total chakra alignment. You look like expensive mouthwash." `say phoenix portrait:phoenix_cyan`
   "I am optimized."
8. A pink hand comes up and bumps the coffee table. A wrench rolls off. `say lucky portrait:lucky_puddle` "Phoenix...
   you didn't say 'my brain thinks'..."
9. Phoenix catches it without looking. `word` THWACK, square to the frame.
10. `say phoenix portrait:phoenix_cyan` "The anxiety was simply unprocessed data. I see the algorithm now. I see the
    rhythm of the Vanguard's bureaucracy. I am operating on absolute certainty."
11. `set` Lucky's PUDDLE node. No toast. The PRACTICE page has it when the player next looks.

### CS5-07 `ch05_knock` Toon 2

1. `word` BAM. `wait 600`. `word` BAM. `wait 600`. `word` BAM. Evenly spaced.
2. `insert` `obj_peephole`: a person in a crisp polo, holding a clipboard, turning their head in right angles. The
   name tag: "INTERN UNIT 74-B (KEVIN)".
3. Diego shoves Sticky down the hall. Sticky: "Whir-clank. Squeak. Whir-clank." `say diego portrait:diego_panic` "Get
   in the biomass, Sticky! Feel the fur!"
4. Phoenix walks past both of them and straightens a tie that is not there. `say phoenix portrait:phoenix_cyan` "Hold
   my calls. I will handle the audit."
5. `save auto`. The door opens. `say kevin` "Vzzt. Acoustic Anomaly registered. State your employee ID and surrender
   your lease deliverables. Vzzt."
6. Phoenix does not blink. `wait 1500`. `say kevin small:true` "Uh, I mean... beep boop. I am here to evict you."
7. `battle ch05_the_audit`. No count-in.

### CS5-08 `ch05_ticket_closed` Toon 1

1. `say kevin` "Vzzt. Pivoting. Ticket closed. Synergizing offline. Vzzt." He turns ninety degrees and marches down
   the stairs. He leaves his clipboard. Phoenix is holding it.
2. The door closes. Diego gives a thumbs up. The coupon goes green: DAY 14 / 30. Bajonka is by the sofa.
3. The puddle, on the floor, looking up. `camera` holds on three eyes for two seconds.
4. The screen goes to Phoenix's face at 3x, cyan, unblinking (`insert` `obj_cyan_face`). `say phoenix
   portrait:phoenix_cyan` "Rent is secure. Now, let's optimize our lunch workflows."
5. `set flags.ch05_audited`, `flags.ch05_midpoint`. `save`. `caption` "TO BE CONTINUED." `title`, until part two is
   merged. After that the caption stays and the game goes on.

### CS5-09 `ch05_sprint` Toon 1

1. `caption` "DAY 21". *(new)* Lucky says nothing about it. `deadline` value DAY 21 / 30. Lucky has a shape again,
   magenta.
2. The fridge door, on the wall, with a grid on it. `say phoenix portrait:phoenix_cyan` "Welcome to sprint planning. I
   have converted the refrigerator into a tracking surface." *(new)* `say diego` "It keeps the milk honest, man."
   *(new)*
3. `insert` `obj_kanban`: TO DO: RECYCLING (LUCKY). DOING: BREAD (STICKY). DONE: EVERYTHING ELSE (PHOENIX). *(new)*
4. `say phoenix portrait:phoenix_cyan` "Lucky. You own recycling. Twenty espresso cups. I will accompany you as a
   stakeholder." *(new)*
5. Shannon, from the armchair, not looking up. `say shannon` "Read your terms, kid. Playing, broadcasting,
   synthesizing. It doesn't say stomping." *(new)* `insert` `embargo_terms`, the three verbs underlined. `set
   flags.ch05_loophole`. `tip` "Riffs that make no sound are open. The rest are still the contract." *(new)*
6. Control, with the band behind Lucky. NEXT: "Take the recycling down the stairs."

What is in the room on Day 21: the cat (Sidequests), TINKER at the save point ("Sticky does it with a bread knife.
Nobody hears it." *(new)*), and Diego by the ironing: `give ironed_shirt`, "It's got a collar, man. It holds you."
*(new)*

### The stairs (free roam) Toon 1

Down two flights with a bag that clinks. Two chokepoints, one a flight. At the bottom, the bins: BOTTLES, PAPER,
FEELINGS. *(new)* The bag goes in. `set flags.ch05_recycled`. LINER NOTES is under the paper. NEXT: "Back upstairs."
The front door runs CS5-10.

### CS5-10 `ch05_stand_up` Toon 1 to 2

1. Black. `caption` "Day 29 of the Acoustic Embargo." `caption` "We survived the audit. We did not survive Phoenix."
   `deadline` value DAY 29 / 30.
2. The kitchen, scrubbed. Phoenix at the head of it with Kevin's clipboard. `say phoenix portrait:phoenix_cyan` "Good
   morning, team. Welcome to our 6:00 AM mandatory stand-up. Let's circle back on our localized sanitation
   deliverables."
3. Diego, in yellow gloves. `say diego` "I've bandwidth-optimized the drying rack, Phoenix. We are seeing a 40%
   increase in ceramic drainage."
4. `say phoenix` "Excellent metric, Diego. However, our dish-soaping workflows are currently bottlenecking at the
   rinse cycle. We need to proactively pivot our sponge utilization."
5. `say phoenix` "Lucky. Your scrubbing metrics are hostile. We need you to align your rotational friction with
   Vanguard core competencies. Less aggression, more synergy."
6. Lucky opens their mouth. The microphone blinks. Lucky closes it. A thumbs up. `say lucky small:true
   portrait:lucky_smile` "Synergy. Right."
7. The player dries. `choice` [Dry the mug], then [Dry the plate], one option each. The towel smokes on the first. On
   the second, `sfx` a long squeak and the word climbs, one letter at a time, to nine. It stops there. The plate
   breaks in Lucky's hands.
8. `say phoenix` "Shattering inventory is a sub-optimal workflow, Lucky. I'm going to have to write you up for a
   negative paradigm shift."
9. Lucky walks out. Scorch marks behind them, one a step. `say diego` "I can leverage the sweeping synergies to cover
   the breakage, boss." `say phoenix` "Touch base with me when it's done, Diego."
10. `set flags.ch05_plate`. Control. NEXT: "The closet." Nobody follows.

### CS5-11 `ch05_weapon` (`ch05_closet`) Toon 1

1. Shannon is on the phone books with a thermos and reading glasses. The cigarette is lit, in a closet made of dog
   hair. Nobody mentions it. `say shannon portrait:shannon_notes` "I was wondering when you'd reach your breaking
   point. The 6:00 AM stand-ups are a violation of the Geneva Conventions."
2. Lucky points at the door, at their own throat, and strangles somebody who is not there (`lucky_charades`, three
   poses, on three confirms).
3. `say shannon` "I agree. But you can't hit them with a guitar. The Panopticon will flag the impact noise. We need an
   alternative weapon."
4. `say shannon` "When I was in the Galactic Navy, I didn't get my commanding officer fired by punching him. I got him
   fired because he didn't properly file a Form 104-B for hazardous waste disposal."
5. `insert` `obj_bylaws`: "VANGUARD HUMAN RESOURCES: BY-LAWS & MANAGERIAL OVERSIGHT (VOLUME IV)". `say shannon` "If
   you want to kill a middle manager..."
6. `sfx thud`. Dust. Hair. `say shannon` "...You use paperwork."
7. `scene paperwork` (The grievance, below).

### CS5-12 `ch05_time_to_file` Toon 1

1. `insert` `obj_grievance`: "FORMAL GRIEVANCE: MANAGERIAL OVERREACH & SYNERGY ABUSE. SUBMITTED BY: LUCKY." Forty
   pages, stapled. `give formal_grievance`. Lucky is hot pink (`fieldStatus`, new variant `lucky_hot`).
2. `say shannon` "It's airtight. Cites three separate violations of localized workflow mandates. It will legally strip
   Phoenix of their clipboard."
3. Lucky's hand on the knob. One nod. `caption` "Time to file." `set flags.ch05_filed`. `save auto`.

### CS5-13 `ch05_mail_slot` Toon 1 to 3

1. The living room. Sticky at the sink, polishing a spoon. `sfx` the mail slot.
2. `insert` `obj_mail_slot`: polished dress shoes on the other side. Nobody says whose.
3. A drum machine comes through the slot. Then another. Then ten more. The word climbs one letter as each one lands,
   and Sticky's head turns a little further each time. It holds at nine.
4. `insert` `obj_drum_machine`: "TEMPO: 340 BPM. TIME SIGNATURE: 11/4. CALIBRATION: OFFENSIVE."
5. The spoon goes down without a sound. The word goes out. Sticky's optics go red (`sticky_red`). `battle
   ch05_osmium_dozen`.

After it: the slap (Boss 2), then `insert` `obj_packing_slip`: "QTY 13. SHIPPED 12." *(new, brief)* Sticky looks at it
for a long time. `give packing_slip`. `set flags.ch05_dozenDown`. Nobody says anything about the number.

### CS5-14 `ch05_blind_spot` Toon 1 to 2

1. Pan to the window. Bajonka is backed against the wall. Pete is standing on his hind legs.
2. `anim pete earpiece`: a paw moves the hair aside. A small light. His eyes are not the same eyes.
3. Pete speaks in subtitled barks: no portrait, no voice, a caption in the lower third under a very small bark
   (speaker record `pete_sub`). "You thought you were the only operator in this sector." Bajonka bares her teeth,
   without a sound, and shifts her weight.
4. A glass-cutter against the pane. "This wasn't about the music. This was about Laserstein's mansion."
5. Sepia, one frame, two seconds: the dome in pieces, and a dog like Pete in a security vest, floating away. "You blew
   the dome. You took my brother."
6. The room again. "I took your peace."
7. The pane comes out. He sets it down on the floor without a sound. The grapple goes out into the city. He salutes.
   He falls backward out of the window.
8. Bajonka runs to the window. She stands on her hind legs on the sill, points out into the city, and barks as hard as
   she can (`anim bajonka bark_silent`). No sound at all, for two full seconds. The word does not light. `say
   narrator` "That was a bark. It was the loudest thing in the building. Nobody heard it." *(new)*
9. Diego walks past, looking at a fork. `say diego` "Excellent airflow on the window, Bajonka. Very synergistic."
10. `set flags.peteGone`.

### CS5-15 `ch05_final_minute` Toon 1 to 3

1. `insert` the coupon. The counter is a clock now: "00:00:45." `deadline` label EMBARGO, `seconds` 45, `long`, held
   while a box is open.
2. The hall door opens. Lucky comes out with the binder. Control. The clock runs. Phoenix is in the kitchen, eleven
   tiles away. NEXT: "File it." If it gets to 0:20 the walk finishes itself.
3. `word` THWUMP. The word climbs to nine and stops. `say phoenix portrait:phoenix_cyan` "Lucky. Unscheduled
   deliverables are a violation of our core workflow."
4. Pages, at one a frame. `say phoenix` "Managerial overreach... unauthorized workflow delegation... citing Vanguard
   code 804-A..."
5. The clock: 00:00:15. Behind them Sticky twists the head off a drum machine that was already dead. He is being
   thorough.
6. The pages stop. `say phoenix` "Ah. You failed to notarize subsection C. This grievance is algorithmically void."
7. 00:00:03. The clock holds. The color drains out of everything that is not pink. The binder is on the floor.
   Control, at half speed. The guitar case is on the sofa. NEXT is blank: nobody has to say it.
8. The case: `sfx` a latch. `sfx` a latch. The laser guitar. 00:00:01.
9. [Plug it in]. `word` KA-CLUNK. The coupon flashes red, then green: "EMBARGO LIFTED." `set flags.embargo` false.
10. **The command window** opens in the room, as it did on the last night of Chapter 4: Lucky's, with no fight under
    it, RIFF gray. "The contract." is struck through. RIFF comes back to white over 600 ms. The window waits, for as
    long as it takes. RIFF is the only command that answers.
11. The player presses it. `word` "KRRRRAAANNNGGGGG!!!!!", `fill`, the whole screen. The first chord of the chapter.
    Lucky is neon pink, arched back, all three eyes open. The clipboard's pages go. Diego's gloves go. The PANOPTICON
    letters light all at once and fall off the screen as objects.
12. `give word krrrraaannnggggg`. `take embargo_terms`. `deadline` null.

### CS5-16 `ch05_aftermath` Toon 1

1. The chord goes down into a hum from the amp. It is the only sound and it is lovely. Paper everywhere. Lucky eases
   to pastel, by themselves.
2. Phoenix's cyan flickers, gray underneath. A hand to the temple. `say phoenix portrait:phoenix_flicker` "My brain
   thinks..."
3. They stop. They look at their hands. `wait 2500`.
4. `sprite phoenix phoenix`. `set flags.cyan` false. There is a spare pair of glasses in the Tupperware. Diego hands
   them over and does not say anything.
5. `say lucky` "Meeting adjourned, boss. We've got a rehearsal."
6. `moneyTick` to 4, label WINDOW. `say narrator` "The window is billed to the unit." *(new)*
7. `caption` "END OF ARC 2, PART 2."

### CS5-17 `ch05_tilt` (the stinger) Toon 1 to 2

1. `caption` "DAY 31". *(new)* Lucky does not correct it. The counter on the wall is dark.
2. The band, set up in the living room. Music, at last: `rehearsal`, low, under the whole scene. Diego clicks his amp
   on.
3. A mug on the coffee table moves. Then the table. It slides the width of the room into the wall. `word` a small
   BONK.
4. The song bends down a quarter tone and stops. The room tilts: 45 degrees, in five steps (`camera tilt`). Everyone
   leans the other way. `say diego` "Huh." *(new)*
5. Black. `set flags.ch5Complete`. `save` prompt "INITIAL HERE TO END CHAPTER 5". `nextChapter`.

## The grievance (`PaperworkScene`)

One new scene, about four minutes, in the closet, on a clipboard-sized form. It is the by-laws on the left and the
form on the right. Lucky is on a deadline and there is no clock: the pressure is the boredom. The meter does not run.

**Subsection A, the violations.** Three things Phoenix did, and a binder of nine tabbed pages. The player turns to the
by-law that fits and stamps it onto the form. Every line is *(new)* except code 804-A.

| What happened | The by-law that fits |
|---|---|
| The 6:00 AM mandatory stand-up | 804-A. MANAGERIAL OVERREACH: "No deliverable before sunrise." |
| "Your scrubbing metrics are hostile." | 611-C. SYNERGY ABUSE: "A metric may not have feelings." |
| Written up for a plate | 212-F. UNAUTHORIZED WORKFLOW DELEGATION: "Crockery is a team." |

The other six pages are wrong, and each has an answer from Shannon: "That's for boats." / "That's for divorces." /
"That one got repealed. I was there." / "That's the index." / "That's a coaster." / "That one's about us." A wrong
stamp costs nothing but the answer. After two on one line she turns the page herself.

**Subsection B, the precedent.** A drawer of three case cards. Two are about parking. The third:

> VANGUARD v. THE FOURTH STATE. CHARGE: INDECENT VOLUME. SENTENCE: RENEWABLE.

`say shannon` "The only act that ever got a longer embargo than you." *(new, brief)* The card is on the form whether
or not the player reads it twice. If the band saw the bracket board in Chapter 4 (`flags.ch04_linerNotes`), `say lucky
small:true` "They were on the board." *(new)* `set flags.ch05_readPrecedent`. This one is never cut.

**The forty pages.** Every page is initialed. Five stamps, each on a held press, and eight pages flip on each one.
Shannon counts under her breath and gets it wrong.

**Subsection C, the notary.** An empty box: NOTARY STAMP HERE. The stamp tray has four stamps and none of them is it.

1. `say shannon` "Notary stamp. It's in the other menu." *(new)*
2. The pause key works here, and so does Options. While the grievance is open, Options has a new row under TEXT:
   **NOTARIZE**, gray. The cursor stops on it. Its help line: "Available in a future update." *(new, brief)*
3. Back on the form, if the player found it (`flags.ch05_sawNotarize`): `say lucky` "That's a lie." / `say shannon`
   "Bureaucracy is a setting." / `say lucky` "Then turn it off." / `say shannon` "It's greyed out." *(new, brief)*
4. [File it] is there from the start. Picked before the player has looked, Shannon says once: "Check Options, kid."
   *(new)* Picked again, it files, and the exchange plays without the player having seen the row.

The form is always filed with subsection C blank. It always fails, on page 34, for that. The row is gone from Options
when the embargo lifts.

## Battle additions

- **The contract, read closely.** `STATE_LOCKS` closes RIFF while `flags.embargo` is set. Once `flags.ch05_loophole`
  is set the lock closes only riffs that light a letter (`model.loudness` above 0). That is every riff with no
  frequency or marked silent: the buffs, the heals, BIOMASS, FLYING SQUIRREL, CROISSANT, DUCT TAPE, PUDDLE, Action
  Item, and two that hit, STOMP and SMOTHER. The lock reads the riff's own row, not the gear, so a felt pick opens
  nothing. The rest say "The contract." HUM makes no noise on the meter and is closed all the same: "Not again."
  *(new)* Syncs are closed.
- **No instruments.** STRUM keeps its numbers and loses its name. Lucky's is LINT ROLL, Phoenix's is MEMO, Diego's is
  SPONGE and Sticky's is SPATULA. *(new)* Each has one new animation. A hit lights one letter, except the memo, which
  lights none.
- **No music.** While `flags.embargo` is set: a fight plays no song, the count-in is four fingers and no voice, a win
  plays no sting, and a level-up is text. The beat clock runs on its frame clock, as it does when muted.
- **BAJONKA** works on the stairs. Lucky mouths it. The THUD is in small type and lights nothing. In the audit: "She
  is watching Pete." In the Dozen: gray. "He has this." *(new)*

## Battles

Numbers are starting points. Ordinary fights are simulated in the build the way Chapter 4's were: 15 to 30% of the
party's HP pool, two to four rounds. Boss 1 and Boss 2 were run as rules-only models for this spec, 4,000 fights a
case, and those numbers are quoted.

**The stairs, two chokepoints.** `ch05_second_floor` (two Decibel Meters and a Smart Lock, 65 XP, $8) and
`ch05_recycling` (a Suggestion Box and two Decibel Meters, 65 XP, $8). Lucky, Phoenix, Diego, Sticky. The rule of the
first: a Decibel Meter hits harder for every letter lit. Quiet starves it. Stomp and Smother were made for this.

**`ch05_boiler` THE BOILER (optional).** At the bottom of the stairs, behind a door that says DO NOT. One enemy, 64
px. It has been humming one note since the building went up and nobody ever audited it. It lights two letters a round
by itself. When the word fills it vents: NOISE 120 on everyone, and the word drops to three. TUNE, and hits that light
nothing, are how to stay ahead of it. 45 XP, $12, and one jammy to everyone on stage: this chapter's. Beaten: "It is
quiet. A tenant somewhere begins to cry." *(new)*

### `ch05_the_audit` BOSS 1: INTERN UNIT 74-B (KEVIN), "The Audit"

Phoenix alone, Cyan. `noFlee`. Losable. No song. Background `doorway`. Nobody has an HP bar in this fight.

The one rule: **answer the question in a complete sentence.**

- **Two bars.** Kevin's is SCRIPT, 100: how much of the robot voice he has left. The band's is FINDINGS, 0 to 100, on
  the right. At 100 the lease is void and it is a game over.
- **Each round he asks about one of three things**: THE NOISE, THE LEASE or THE METRICS. It is on the SETLIST beside
  his name before the player acts.
- **The hand.** Phoenix's command window is five cards, from a deck of eighteen. A card is an OPENER, a SUBJECT or a
  CLOSER, with its own shape and color, and a weight of 5, 6 or 7. Subjects also carry one of the three topics.

| Openers | Subjects | Closers |
|---|---|---|
| WE ARE SYNERGIZING | OUR AUDIO-WELLNESS INITIATIVE (noise) | PROACTIVELY |
| WE ARE BETA-TESTING | OUR SILENCE DELIVERABLES (noise) | GOING FORWARD |
| WE ARE LEVERAGING | OUR TENANT-RETENTION BANDWIDTH (lease) | AT SCALE |
| WE ARE ALIGNING | OUR LOCALIZED PARADIGM (lease) | HOLISTICALLY |
| WE ARE PIVOTING | OUR CORE COMPETENCIES (metrics) | PER MY LAST EMAIL |
| WE ARE ONBOARDING | OUR SYNERGY METRICS (metrics) | BY END OF DAY |

- **A sentence** is one of each. It takes its weight off SCRIPT. If its subject is what he asked about, it is half
  again and he is PROCESSING: he loses his turn. The first sentence of the fight always does. The words leave
  Phoenix's mouth as objects and hang in the doorway.
- **A fragment**, one or two cards, is worth half and stops nothing.
- **A word he has heard** is worth half and cannot stun him. There are six of each. It is a fight about vocabulary.
- **CIRCLE BACK**, once a round, free: swap up to two cards. The draw always includes a missing part if the deck has
  one.
- **His turn**, if he gets it: he writes something down. FINDINGS +25 (14 on EASY, 34 on HARD). Lines, all *(new)*
  after the first: "Vzzt... Processing bandwidth?" / "Vzzt. Please rephrase in the form of a deliverable." / "My form
  does not have a box for that." / (small) "I have to put something in the box."
- **The slips.** At 66 and 33 he says something in his own voice, small: "Is that bread?" / "I'm not supposed to use
  the elevator." *(new)* His sprite stands like a person for one second.
- **KEVIN.** A sixth card, gray from the first round: "He still has a script." His name tag is on his sprite the whole
  time. At SCRIPT 0 it is the only card. The player plays it and the comic's page 19 runs: `say phoenix` "Negative,
  Intern Unit. You have misread the localized paradigm. There was no anomaly." / "We were proactively beta-testing a
  disruptive audio-wellness initiative to maximize tenant-retention bandwidth." / `say phoenix` "Exactly. We are
  synergizing our holistic silence deliverables to align with Vanguard core competencies. Writing us up would
  negatively impact your quarterly synergy metrics, Kevin." He drops the pen. `say kevin small:true` "My... my
  metrics?" One cyan hand on his shoulder. "Close the ticket, Kevin. Let's touch base offline in Q4. Pivot." -> `win`.
- **Loss.** FINDINGS 100. `onLose: gameover`. The retry is the checkpoint at the door.
- Reward: 150 XP to the whole band, $0.
- **Modeled** (400 fights a cell). A player who answers the question wins in about five and a half rounds with FINDINGS
  near 20: every time on EASY, 96 in 100 on NORMAL, 89 on HARD. One who only makes sentences wins in about six with
  FINDINGS near 47: every time on EASY, 84 in 100 on NORMAL, 66 on HARD. One who only plays fragments always loses, in
  round four on NORMAL.

### `ch05_osmium_dozen` BOSS 2: THE OSMIUM DOZEN, "13/8 Assassin"

Sticky alone, in the living room, with the sound off. `noFlee`. Losable. Background `apartment`.

The one rule: **a rhythm fight you cannot hear.**

- **NOISE replaces HP.** Sticky has no HP bar here. He has the word, at zero. Ten letters is a game over. The fight
  does not end while any are lit.
- **A round is one bar of thirteen**, 2.6 seconds, on the lamp Chapter 3 taught: 3 3 3 2 2. There is no click and no
  kick. The lamp is all there is.
- **On each accent one machine is about to sound.** It shows how to stop it, and the whole bar is on screen before it
  starts:

| It is | Press | Sticky | What the player sees |
|---|---|---|---|
| closed, the speaker shaking | LEFT | STOMPS it flat | the case goes down a pixel at a time |
| open, tiny cymbals out | UP | SMOTHERS it | `word` Fwump., very small |
| trailing wires, winding up | RIGHT | RIPS it | a gear, caught |

- **Three waves of four.** The first four take one hit each, the next four two, the last four three: twenty-four hits.
  The machines keep 11/4 among themselves, wrongly, and never line up with him.
- **Late, early or wrong**: the machine gets a sound out. One letter. It is back in the next bar.
- **A clean bar** puts out three.
- **Between bars**: [HUSH], the next bar, or [LISTEN]. LISTEN puts out three letters, and a machine he already
  finished twitches and wants one more hit.
- **The last one.** When the twelfth goes down, Sticky stands still and the lit letters go out, two a second. A press
  adds one. `tip` "Do not move." *(new)*
- **No music, on purpose.** There are no sounds at all in this fight except what the player lets through. A sound the
  player lets through is a real one: a bad kick drum, in 11/4, at full volume.
- **TIMING** applies as everywhere. AUTO lands every press and asks only for the direction. EASY charges a letter for
  every second miss.
- **Loss.** Ten letters. `onLose: gameover`. The retry is the checkpoint at the closet.
- Reward: 160 XP to the whole band, $0.
- **Modeled.** A player who lands 85% never loses and takes about eight bars. At 70%, LISTENing at seven letters, they
  win practically always. At 60%, about nineteen times in twenty. At 50%, three in four.

**The slap.** The fight is won and the word is at zero. Then the win sting starts, for the first time in thirty days,
at full volume: D, E... A pink arm comes out from under the hall door and reaches into the frame. [Confirm] in the gap
before the last chord (600 ms; 1200 on WIDE; AUTO lands it): `word` SQUELCH, and the A never plays. `set
flags.ch05_slapped`. Miss it and the A plays, and the word goes to nine in one frame, holds, and goes out. The fight
stays won. Either way, `say lucky small:true` "I've wanted to skip that since the van." *(new, brief)*

## Party and progression

The critical path arrives at level 16 with 1,446 XP. Level 17 is 1,625, 18 is 1,850 and 19 is 2,090.

| Where | XP | Running | Level |
|---|---|---|---|
| The audit | 150 | 1,596 | 16 |
| The stairs, first chokepoint | 65 | 1,661 | 17 |
| The stairs, second chokepoint | 65 | 1,726 | 17 |
| The Osmium Dozen | 160 | 1,886 | 18 |
| Optional: the Boiler | 45 | 1,931 | 18 |

440 on the critical path, against PROGRESSION's 445. A full clear of Chapters 1 to 5 ends at 18, not 20, for the
reason Chapter 4's did. Everyone gets full XP from the solo fights, as PROGRESSION says. No tier opens.

What the chapter gives for free: PUDDLE (Lucky), CYAN (forced, then gone until Chapter 7), and the word
**KRRRRAAANNNGGGGG** (Punk 3): NOISE on all enemies at POW 240, and the band's AMP refills.

## Enemies

Stats are HP / ATK / DEF / SPD. The band has no loud riffs, so HP is lower than Chapter 4's.

| id | Name | Size | Stats | Moves |
|---|---|---|---|---|
| `kevin` | INTERN UNIT 74-B | 48 | bar: SCRIPT | Asks. Writes it down. `boss` |
| `osmium_machine` | OSMIUM UNIT | 32 | hits, not HP | closed, open, trailing. Twelve of them, four on stage |
| `decibel_meter` | Decibel Meter | 32 | 240 / 32 / 12 / 15 | Reading (NOISE 40, +12 for each lit letter); Calibrate (lights one) |
| `smart_lock` | Smart Lock | 32 | 300 / 34 / 22 / 8 | Latch (PHYS 90); Deadbolt (STUCK). `armored` |
| `suggestion_box` | Suggestion Box | 32 | 280 / 28 / 12 / 12 | "Have you considered less?" (ATK -20%); Anonymous (heals an ally 50); Slot (PHYS 80) |
| `boiler` | THE BOILER | 64 | 900 / 36 / 18 / 4 | One Note (lights two); Vent (NOISE 120, all, when the word is full); Knock (PHYS 100) |

No potatoes, and nobody the band should feel bad about hitting. Kevin is a person, so nobody hits him. Phoenix cannot
scan while Cyan, so the five below Kevin carry no scan line, and the data test is told why. `dog` lines: the
Suggestion Box asks, "Is that a dog? Would you say you are satisfied with the dog?" *(new)* The meters, the lock and
the Boiler have no voice.

## Items and money

| id | Name | Kind | Effect or line |
|---|---|---|---|
| `ironed_shirt` | Ironed Shirt | WEAR: Lucky, Phoenix, Diego | DEF +8. "It has a crease. It means it." From Diego, Day 21 |
| `vanguard_espresso` | Vanguard Espresso | item, $3 | heals 8 AMP. "Lucky has had twenty." |
| `croissant_item` | Croissant | item | revives at 30%. Sticky leaves two by the save point |
| `lint_strip` | Lint Strip | item, $4 | puts out four letters, in a fight or in a room |
| `formal_grievance`, `packing_slip`, `noise_complaint` (optional), `credit_ch05` (optional) | | key items | |

- **The shop** is a vending machine on the bottom landing (`ch05_vending`): Espresso, Lint Strip, Jumper Cables,
  Hotdish.
- **No instrument and no rig this chapter.** PROGRESSION gives every chapter one of each. The band is not allowed to
  play one, and Chapter 6 takes both the same night. The step is WEAR, which the collision leaves.
- **Money.** $4 in, $16 on the critical path, $28 on a full clear. The window takes it back to $4.
- **Gear layers** for the shirt, on Lucky's and Phoenix's map and battle sheets, Cyan's included. Under the collar all
  three of Lucky's eyes show.

## Sidequests

**ANSWERS TO 'NO.'** Day 21, in the apartment, from the first time Lucky has control.

1. She comes up out of the crater, walks the counter, and gets on the shelf over the coupon, under the microphone. The
   word lights one letter by itself.
2. Bajonka and Pete both turn to look at her. Neither moves. They stay like that until she is gone. `say narrator` "It
   is a truce." *(new)*
3. Confirm at the shelf. The one verb, twice: **[No.]** four pips, **[no]** one pip. She answers to it at any volume.
   With `flags.foundNo` she looks up before Lucky has said it.
4. She looks at Lucky. `wait 2000`. She goes back down the hole. Nobody stops her. `set flags.ch05_saidNo`. It pays
   nothing.
5. **The stairwell.** The flyers, more tired as they go down: "STILL LOST. STILL 'NO.'" and at the bottom "IF FOUND,
   DO NOT TELL HER I ASKED." *(new, brief)* They have tabs: `give no_tab`, if the save has none.
6. **Downstairs.** [Pour] under the door. The bowl: "NO, it says. It is full." The wall of flyers. The hole in the
   ceiling: "That is your kitchen." *(new, all)* Lucky says nothing. `set flags.ch05_downstairs`. A later chapter can
   read it.

**LINER NOTES.** Under the paper in the recycling: a demo, no case. "THE NOTICES. THIRTY DAYS (DEMO). BASS: DALE
NIXON." *(new)* `give credit_ch05`. A save without `credit_ch04` finds that one in the same bin: "a bracket, printed,
folded in four." Phoenix, Cyan: "Dale Nixon is an optimal resource." *(new)*

Neither has a flyer of its own to take, so the TABS page gains nothing but the credit.

## Audio

No new songs. The chapter's sound is its effects: the iron, the whir in thirteen, tape, a stamp, the grid, the latch.
New SFX: `hum_two_notes`, `iron_hiss`, `whir_138`, `tape_peel`, `grid_scan`, `stamp_soft`, `glass_break`, `bad_kick`,
`mail_slot`, `glass_cutter`, `grapple`, `kaclunk`, and `krrrraaannnggggg`, which should be the biggest sound in the
game so far. `rehearsal` comes back for Day 31.

## Content inventory

- **Map sprites:** `lucky_puddle`, `lucky_smile` (portrait), `lucky_hot` (variant), `lucky_charades`, `phoenix_cyan`,
  `kevin`, `sticky_red` (variant), an apron for `sticky`, a tie and gloves for `diego`, `pete` (new anims: lick,
  stand, earpiece, cutter, salute), `pete_brother` (Pete's own drawing, in a vest), `bajonka_turtleneck` (shipped; new
  anims: crawl, slide, look out, snarl, hind legs, silent bark), `cat_no` (shipped; a walk), `shannon` (reading
  glasses), and the four stair enemies.
- **Portraits:** `lucky_smile`, `lucky_puddle`, `lucky_hot`, `phoenix_cyan`, `phoenix_flicker`, `kevin`.
- **Battle sprites:** `phoenix_cyan_battle`, `kevin_b` (48: robot, person, writing, processing), `osmium_machine_b`
  (closed, open, wires, flat), `sticky_battle` (stomp, smother, rip), the four STRUM stand-ins, `decibel_meter_b`,
  `smart_lock_b`, `suggestion_box_b`, `boiler_b` (64).
- **Objects:** the coupon, the microphone, the ironing board amp, the toaster and its tally, the cup and its math, the
  dossier, the thermal lenses, the peephole, the kanban, the by-laws, the grievance, the mail slot, the drum machine's
  screen, the packing slip, the pane, the grapple.
- **Words:** SKRRRCH, THWACK, THWUMP, KA-CLUNK, Fwump., KRRRRAAANNNGGGGG.
- **Data:** five maps, about seven script files, `npcs/ch05.json`, five encounters, six enemies, `scripts/ch05.js`.
  Tiles: the Sanctuary, the hallway, the stairs, the clean kitchen. Battle backgrounds: `doorway`, `stairwell`.

## Engine extensions required

| # | Extension | Where | Fallback |
|---|---|---|---|
| E5-1 | A costed option: `loud: n` on a `choice` option and on an entity's script, drawn as pips | `EventRunner`, `ListMenu`, `Noise` | the cost is in the option's hint |
| E5-2 | `noise.reset` (letters after the tenth) and a word per map for the full meter | `Noise`, `BattleModel` | the Library's reset, to zero |
| E5-3 | The puddle: a player form with `low` tiles, no hands, no run; [Pour] | `ExploreScene`, `Entities` | each gap is a `choice` that moves Lucky through |
| E5-4 | `beams`: sweeping lines, gap tiles as cover, a put-back point | `ExploreScene`, `MapLoader` | lines that blink on and off in place |
| E5-5 | `say` with `live: true`: a box that closes itself and does not lock the player; it covers rows 10 to 13 from `beams` | `UIScene`, `EventRunner` | the box is a modal pause that also freezes the grid, and Lucky moves three tiles under it by script |
| E5-6 | The Cyan stance: a flag that swaps a member's sheets, locks and numbers, and the beige PUNK label | `setup.js`, `BattleModel`, `BattleHUD`, `Gear` | an encounter `locks` list and a stat status |
| E5-7 | The embargo lock by loudness, once `ch05_loophole` | `setup.js`, `BattleModel.lockFor` | a list of open riff ids |
| E5-8 | Silence: no song, sting, voice or level-up jingle under a flag; renamed STRUMs | `BattleScene`, `Audio` | `music: null` and `noSting` on each encounter |
| E5-9 | The card hand: a command window of cards, CIRCLE BACK, sentences, a second bar that loses | `BattleModel` (pure), `BattleScene`, a card panel | TALK's window: three handles a round, one that fits |
| E5-10 | The silent bar: five prompts on the grid, each with a direction; `action.hush` | `BeatClock`, `BattleModel`, `BattleScene` | the shipped thirteen-step grid with one button, and the direction chosen for the player |
| E5-11 | The sting that can be slapped | `BattleScene` | it is slapped every time |
| E5-12 | `PaperworkScene`, and a conditional Options row | a new scene, `Options.js` | three `choice` menus and an `insert` |
| E5-13 | `commandWindow` with `unlock` and `wait`: a command comes back and the player presses it | `FieldCommandWindow` | it plays by itself on the next confirm |
| E5-14 | `deadline` with `long` (00:00:45), a hold and a floor; `camera tilt` | `Deadline`, `EventRunner` | text values set by the script; the furniture slides and the camera does not tilt |

E5-1, E5-3, E5-6 and E5-11 are used again (Chapters 7 to 12). Nothing here changes the save format. The save stays
`version: 2`.

## Tests

- **Fast.** `data.test`: ids resolve; no map or encounter of this chapter names a song before `ch05_lifted`; no
  Phoenix line while Cyan contains "my brain thinks", and the first one after the chord does; Bajonka has no line, and
  no move or anim outside a `blackout` except in `ch05_cold_war` and `ch05_blind_spot`, which join the list Chapter 4
  started; nobody comments on QTY 13; the precedent's text is the brief's; every `next` step says something; the CH5
  fixture. `battle.test`: every rule in the two boss sections, the loudness lock with each riff in the game, HUM
  closed, a Decibel Meter by letters, the Boiler's vent, Cyan's numbers. `field.test`: the tenth letter, the third
  anomaly, the long clock.
- **`tests/chapter5_engine.mjs`**, a dev room: a gap, a beam, a box as cover, [Pour], the hand, the silent bar, the
  slap both ways, the gray Options row.
- **`tests/chapter5.mjs`**, honest: `ch05_start.json` to the title with every canon line in order. It checks that the
  audio engine was asked for no song until the chord. It writes `ch05_mid.json` and `ch06_start.json`.
- **`tests/chapter5_wrong.mjs`**, the twin: three anomalies and the complaint; the puddle scanned at every line and
  "No hands."; the audit lost and retried, and won on unmatched sentences; the errand refused; loud riffs pressed on
  the stairs; every wrong by-law; the grievance filed without looking in Options; the Dozen lost and retried, and won
  by LISTENing; the slap missed; the final walk not taken; nobody at the shelf; a save with no Chapter 4 credit.
- Every earlier chapter's suites stay green.

## Build slices

**Part one: Day 14.** (1) Engine A: E5-1 to E5-6 and E5-9. (2) Maps, cutscenes and the puddle run. (3) The audit. (4)
Art and sound. (5) The proof, to the midpoint save.

**Part two: Days 21 to 30.** (6) Engine B: E5-7, E5-8, E5-10 to E5-14. (7) Maps and cutscenes, the stairs, the
grievance. (8) The stairs fights and the Dozen. (9) Art and sound. (10) The proof, `ch06_start.json` and Chapter 6's
stub, the roadmap and the bible.

## Risks and cuts

**Risks.**

1. **One-off systems.** The brief warns about this chapter by name. Three things keep it down: one meter does three
   jobs, the Dozen is the Chapter 3 grid with directions, and the audit's rules are a pure model that is testable
   without a browser. The two that are truly new and used once are the card hand and the grievance.
2. **Silence can read as a bug.** The card has no sound and the first line is a caption that says why. The iron hiss
   and the whir come in the first thirty seconds, so the player knows the speakers work.
3. **A rhythm fight with no sound** is hard for anyone who plays by ear. The whole bar is shown first, AUTO exists,
   and LISTEN is always there.
4. **The puddle run repeats itself.** Two screens. If it drags, it loses one.
5. **Ninety minutes of Lucky unhappy.** The jokes belong to everyone else, and the chord has to be worth it.

**Cuts, in order.** The first is cut first.

1. The Boiler. Its jammy goes to the second chokepoint.
2. The vending machine and the Lint Strip.
3. The hall screen of the puddle run.
4. The second stairs chokepoint. Its XP moves to the first.
5. The downstairs room. The door stays, with light under it.
6. The harvest: three tufts, not six.
7. The nine pages of by-laws: five.
8. LISTEN, and the third wave of the Dozen.
9. The puddle run, to its fallback.
10. The card hand, to TALK's window.

**Never cut:** DAY 14 being right; the hum the player did not press; "my brain thinks" going missing and coming back;
Kevin's name; THE FOURTH STATE; the gray NOTARIZE; QTY 13, SHIPPED 12; Pete's window; the slap; the player's own hand
on RIFF; Day 31.

## Decided by Lucky

1. **Bajonka is on screen for the Cold War and at Pete's window.** She crawls, slides the folder, snarls, points and
   barks without a sound, as the comic draws it. The exception covers those two scenes and no more. Everywhere else in
   the chapter she is still or in the dark. She does not speak. Nobody in the room notices.
2. **Pete's brother is redrawn as a dog like Pete**, here and in Chapter 3. `mop_vest` gets the new drawing, and
   Chapter 3's three mop lines are changed to match, in part two.
3. **The stairwell is on the critical path**, with the chapter's two ordinary fights.

## Calls made in this spec

**Story and staging.**

1. **Part one is Issue 5 and part two is Issue 6.** The comic's own "TO BE CONTINUED." is the split.
2. **Day 21 is new.** The comic jumps from Day 14 to Day 29. The cat's visit is "mid-embargo", so there is a middle.
3. **The hum is not a button.** It is the two notes the player hears Lucky make. Nobody chose it.
4. **Phoenix's glasses come back** from a spare pair in the Tupperware. In the comic they shatter and are not
   mentioned again.
5. **Phoenix comes along on the stairs** as a stakeholder, so Cyan is played as well as watched.
6. **Shannon reads the three verbs.** The terms Chapter 4 shipped close playing, broadcasting and synthesizing. A
   stomp is none of them. That is what reopens the silent riffs. It is her first loophole, before the big one.
7. **The crater goes through the floor.** The cat's person lives under the band. The brief puts the bowl downstairs,
   and this is how she gets in.
8. **Pete's captions are the comic's subtitled barks.** He speaks once and nobody but Bajonka hears it.
9. **Alibi is shoes.** Nobody names him. He has no line in the chapter.
10. **Bajonka's nod after the audit is left out.** The comic has it. The exception is for two scenes and this is not
    one of them. She is in the room.
11. **The coupon's clock is played**, for eleven tiles, and cannot be lost.
12. **RIFF comes back in the window that took it.** Chapter 4 ended on that window going gray by itself. Here the
    player presses it.
13. **The guitar is in its case, on the sofa**, since Chapter 4 closed two latches on it. The comic has it loose.
14. **A window costs what the band has, less four dollars.**
15. **The precedent gets one line from Lucky** if they saw the board in Chapter 4.

**Systems.**

16. **The meter is the word PANOPTICON.** It has ten letters, the same as the Library's.
17. **The tenth letter is not a game over.** The room is looking for music, and a crash is not music. The brief does
    not say what filling it does.
18. **FINDINGS is how the audit is lost.** The brief gives the cards, the chain of three, the stun and the finisher.
    The rest is this spec's.
19. **NOISE in the Dozen can be lit and must be back at zero to win.** The brief says it "must stay at zero". A strict
    reading is one miss and a game over.
20. **The Dozen is played in directions on the thirteen.**
21. **STRUM is renamed and not closed.** A band with no command is not a fight.
22. **HUM is closed** though it is silent on the meter.
23. **PUDDLE in a fight** is a free dodge, once.
24. **No instrument, no rig**, and the shirt instead.
25. **THE NOISE COMPLAINT** is a PAST DUE citation, for a third anomaly.
26. **The Boiler is this chapter's jammy.** PROGRESSION counts ten and does not say which chapters.
27. **New names:** the Decibel Meter, the Smart Lock, the Suggestion Box, the Boiler, Action Item, the Ironed Shirt,
    Vanguard Espresso, the Lint Strip, THE NOTICES, the by-law numbers other than 804-A, and the status PROCESSING.
    None is a real person's.

## Defaults used

- The bible's sidequest open question 3 (sidequests are flyers, the log is TABS). Neither stop here has a tab of its
  own.
- `docs/PROGRESSION.md` as written for CYAN, PUDDLE's name, the silent kit's loan of Rip, and the word
  KRRRRAAANNNGGGGG.
- The brief as written for the fourth-wall gags, the precedent, the packing slip and the credit's place.
- No other open question in the bible touches this chapter.

## Bible and roadmap changes the build makes

This pull request changes no story. The build's two pull requests carry these.

- **Roadmap:** Chapter 5's status, one half at a time; systems rows for the puddle, costed options, the silent grid
  and the card hand; the ledger rows below.
- **Bible:** Phoenix's spare glasses; the crater going through; Pete's window; the voice rule on Bajonka, with Lucky's
  second exception (CLAUDE.md gets the same sentence); Pete's brother as a dog.
- **`docs/chapters/CH05_BRIEF.md`:** Day 21, the stairs, what a full meter does, how the audit is lost.
- **`docs/PROGRESSION.md`:** PUDDLE's effect, Action Item, Chapter 5's XP row, and no gear step here.

## What later chapters read

| State | Written | Read |
|---|---|---|
| `flags.embargo` false; RIFF open; `embargo_terms` gone | CS5-15 | every chapter |
| The word KRRRRAAANNNGGGGG | CS5-15 | every chapter |
| PUDDLE, Lucky's story node | CS5-06 | every chapter |
| `flags.cyan`, set and then cleared; the sheets | CS5-06, CS5-16 | Ch 7: Cyan as a toggle |
| `packing_slip`: QTY 13, SHIPPED 12 | after the Dozen | Ch 10; Ch 11 STICKY-R |
| `flags.ch05_readPrecedent`: VANGUARD v. THE FOURTH STATE | the grievance | Ch 11: Sledge |
| `flags.peteGone`; his grudge | CS5-14 | Ch 11: the kennels |
| `flags.ch05_saidNo`, `flags.ch05_downstairs`; `no_tab` | the shelf; the stairs | Ch 7, 9 and 10: the cat |
| `noise_complaint` (optional) | the third anomaly | PAST DUE: Ch 7, 10, 12 |
| `credit_ch05` (optional) | the recycling | LINER NOTES; Ch 12 |
| `flags.ch05_slapped` | after the Dozen | Ch 10: the sting in thirteen for good |
| `ironed_shirt` (WEAR) | Diego | survives the collision if worn |
| Kevin's clipboard; the Sanctuary | CS5-08; CS5-03 | Ch 6: THE DEPOSIT; the guest book |
| $4; the apartment, tilted | CS5-17 | Ch 6 opens on it |
