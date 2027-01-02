# Chapter 4 Design: Battle of the Bands

The build document for Chapter 4. It is written from `docs/chapters/CH04_BRIEF.md`, the bible, the comic
(`docs/comic-outlines/Issue 4 Page Outline.txt`) and `docs/PROGRESSION.md`, in the shape of `docs/DESIGN.md` and
`docs/chapters/CH03_DESIGN.md`. Where this document and `docs/ARCHITECTURE.md` disagree, ARCHITECTURE wins on how
it is wired and this document wins on what the chapter is. Everything the chapter needs that the engine does not
have is listed once, under **Engine extensions required**, with a fallback.

Target: 95 to 110 minutes from CONTINUE on an end-of-Chapter-3 save to END OF ARC 1. Estimated 97 minutes on the
critical path and about 118 with everything optional. The roadmap says 1.75 hours. The chapter is one comic issue
and one new mid-boss. It is built in two halves that split at the save after the opening round, and each half is
its own pull request.

Lines in quotes are verbatim from the comic unless tagged *(new)*. Lines tagged *(new, brief)* are the brief's
own lines. Everything tagged *(new)* can be improved. A comic line that ends in a dash is written here without
the dash, and the step says what cuts it off. The poopoopeepee man's list is used as the brief has it, seven
names, and nothing is added to it.

## Pillars

1. **Three grids on one stage.** The poopoopeepee man swings. Alibi is quantized in four. Sticky is in thirteen.
   The player learns to hit late, then to stand where four is not, then to be loud on thirteen. Each grid is one
   fight and one new input.
2. **Tacky against boring.** The judges' scale is set before the judges use it. The poopoopeepee man is tacky
   and never boring. Alibi is tacky and boring. The band is a mess, and it is loud.
3. **The last boss has no health. He has taste.** THE FINGER fills when the band plays wrong on purpose and
   drains when it plays clean. Everything the game has rewarded so far costs the player here.
4. **Bajonka loses once.** The player is at the controls when it happens. It is the one time the game shows
   her work, and all of it is on screen: the roll, the vault, the headband, the wire strippers.
5. **Lucky signs with their eyes open.** Diego reads the clause out loud. Lucky signs anyway, for Phoenix. The
   bill arrives in the last scene, and it is the RIFF command.
6. **The prize is not money.** A coupon pays the rent and nothing else. The chapter ends with four dollars, a
   crater in the kitchen and DAY 1 / 30.

## Scene-by-scene flow

Cutscene ids (CS4-nn) are script ids under `src/data/scripts/ch04_*.json`. Battle ids are keys in
`src/data/encounters.json` and, for scripted fights, `src/engine/battle/scripts/ch04.js`. Minutes are for a
first-time reader.

**Part one: the opening round.**

| # | Scene | Toon | Map / scene | Cutscenes and battles | min |
|---|---|---|---|---|---|
| 1 | Twenty-nine days later | 2 | card, `ch04_strip` | CS4-01 `ch04_start` (the card; the phone; the hill and the amp) | 2 |
| 2 | The Strip | 2 | `ch04_strip` | free roam uphill; two on-map fights (Feral Scooters). Optional: the Ad Blimp, the brisket truck | 8 |
| 3 | The Scout | 2 to 1 | `ch04_strip` | CS4-02 `ch04_scout` (un-optimized; the coupon; the Acoustic Embargo; [Sign it]); save | 4 |
| 4 | Princess Bajonka vs. Pete | 1 to 2 | `ch04_apartment` | CS4-03 `ch04_usurper` (the card; the wall); the sequence, CS4-04 `ch04_counter_offensive`; CS4-05 `ch04_friendly_fire` (SQUEAK. KABOOM.) | 6 |
| 5 | The grounds | 1 | `ch04_grounds` | CS4-06 `ch04_gate` (wristbands); two on-map fights; the merch row; hospitality. Optional: the Line | 9 |
| 6 | The waiting room | 1 | `ch04_backstage` | CS4-07 `ch04_waiting_room` (the hazard); CS4-08 `ch04_nice_bassist` (Greg; the bass; the variables; friction); the bracket board; the riser | 5 |
| 7 | The Side Stage | 1 | `ch04_side_stage` | CS4-09 `ch04_side_stage` (him; Earl; two clean shirts) | 2 |
| 8 | **Mid-boss** | 2 | `ch04_side_stage` | CS4-10 `ch04_round_one`; **`ch04_bring_it_back`** (IMMINENT; swing; the list) | 9 |
| 9 | Sanitation | 1 | `ch04_side_stage`, `ch04_backstage` | CS4-11 `ch04_sanitation` (the board; the gear; Earl; PONCHO); save | 2 |

**Part two: the Main Stage.**

| # | Scene | Toon | Map / scene | Cutscenes and battles | min |
|---|---|---|---|---|---|
| 10 | Between rounds | 1 | `ch04_grounds`, `ch04_lot`, `ch04_backstage` | free roam; tier 2 on the PRACTICE page. Optional: THE LOT (**`ch04_the_lot`**), TWO WATERS, LINER NOTES | 4 (+13) |
| 11 | The Tall Guitarist | 1 | `ch04_main_stage` | CS4-12 `ch04_tall_guitarist` (the table; the glass; the sponsor) | 2 |
| 12 | Taking the stage | 1 | `ch04_backstage` | CS4-13 `ch04_monitor` (a math test and a dentist appointment); checkpoint | 2 |
| 13 | **Boss, phase 1** | 2 | `ch04_main_stage` | **`ch04_great_big_thing`** (four against thirteen); CS4-14 `ch04_ruling` (the lyric; BZZZZT; tacky and boring; the word) | 11 |
| 14 | The load-in | 2 | `ch04_main_stage` | CS4-15 `ch04_load_in` (grease; syrup; "Sorry about your divorce."); checkpoint | 2 |
| 15 | **Boss, phase 2** | 2 to 3 | `ch04_main_stage` | **`ch04_the_finger`** (THE JUDGES' TABLE; no HP) | 10 |
| 16 | The approval | 1 | `ch04_main_stage` | CS4-16 `ch04_approval` (the thumb; the chip; Greg; the ledger) | 3 |
| 17 | The warzone | 2 to 1 | `ch04_apartment` | CS4-17 `ch04_warzone` (the crater; the window); CS4-18 `ch04_transaction` (CANCELLED; the puddle; four dollars) | 4 |
| 18 | The Panopticon | 1 to 0 | `ch04_apartment` | CS4-19 `ch04_panopticon` (the strings; the eye; the latches; RIFF; DAY 1 / 30); save; title | 3 |

Totals: 47 minutes for part one and 41 for part two, plus about 9 of menus, shops and walking. 10 encounters: 3
scripted on the critical path, 4 on-map fights in chokepoints (two on the Strip, two on the grounds), 2 optional
on-map fights and 1 optional scripted fight that pays a jammy. Party level on the critical path: 13 on the hill,
14 at the backstage door, 15 after Alibi, 16 at the thumb.

**Flag spine.** Gating lives only in entity and exit conditions, so `__slime.warp` and `setFlag` can jump a test
to any scene.

```
TITLE -CONTINUE (flags.ch3Complete)-> ch04_start: state.chapter = 4, ch4Started, vars.ch04SaveBase,
  EVICTION: 24 HOURS, Phoenix MELTING outdoors
ch04_strip  two chokepoints -> the hilltop trigger: ch04_scout -> ch04_signed (+bracket_wristband,
  +embargo_terms; Lucky dull pink) -save-> ch04_usurper (the card)
ch04_apartment  solo: Bajonka, on screen. ch04_counter_offensive: ch04_stash -> ch04_mineSet -> ch04_spliced
  -> ch04_toySet (vars.ch04_toyTile)
  -> ch04_armed -> ch04_friendly_fire -> ch04_kaboom -> back to ch04_strip, the gate
ch04_grounds  ch04_gate -> two chokepoints -> the backstage door (wristband)
ch04_backstage  ch04_waiting_room -> ch04_nice_bassist -> metGreg, ch04_sawRig -> the Side Stage door opens
ch04_side_stage  ch04_side_stage -> stage steps [Take the stage] (checkpoint): ch04_round_one
  -> ch04_bring_it_back -> ch04_roundOne (vars.ch04_listDepth 0..8; vars.crowdBank += 30..46)
  -> ch04_sanitation (+poncho; +sticker_greats at 7) -save-> ch04_midpoint
ch04_grounds / ch04_lot / ch04_backstage  free roam -> the Main Stage door (flags.ch04_midpoint)
ch04_main_stage  ch04_tall_guitarist -> ch04_sawJudges -> backstage monitor: ch04_monitor (checkpoint)
  -> ch04_great_big_thing -> ch04_ruling -> alibiBuzzed (+word bzzzzt) -> ch04_load_in (checkpoint)
  -> ch04_the_finger -> ch04_thumb (vars.crowdBank += 40..60) -> ch04_approval (+rent_coupon; ch04_ledgerSeen)
ch04_apartment  ch04_warzone -> ch04_transaction -> evictionCancelled (-rent_coupon; money falls to 4)
  -> the guitar case [Pick it up]: ch04_panopticon -> embargo (RIFF closed), EMBARGO: DAY 1 / 30
  -> ch4Complete -save-> ch05_start
Side flags (never gate the spine): cleared_<enemyId>, trig_<map>_<id>, ch04_lotTaken, ch04_lotDone,
ch04_lotFuelOut, ch04_watersTaken, ch04_watersDone, ch04_sessionBand (the silver wristband), ch04_linerNotes,
ch04_tonnage (the honor box), ch04_sponsorTalked, ch04_fingerClean (vars), ch04_tinkered,
vars.ch04_toyTile, vars.ch04_seen, vars.ch04_treats, vars.ch04_xCount.
Retry and resume flags (read only by the onEnter hooks): ch04_roundOneStarted, ch04_secondHalf, ch04_fingerStarted.
```

Until part two is merged, `ch04_sanitation` ends on the save and TO BE CONTINUED, the way `ch04_start` is a stub
today. It does not set `ch4Complete`. A save made there stands backstage with `ch04_midpoint` set, and part two's
`ch04_backstage_enter` picks it up.

## Maps

All maps use the ARCHITECTURE section 4 format. Coordinates are left to the build, which fixes them, and the
playthrough test reads them from the data. "Save" is a `type: "save"` Bajonka entity, and she is always already
sitting there when the band arrives (call 7).

| id | Name | W x H | Tileset | Music | Exits | Save |
|---|---|---|---|---|---|---|
| `ch04_strip` | The Strip, South by South-Wasteland | 48x16 | `wasteland` | `ch04_strip` | E -> grounds (the gate, after the Scout) | at the gate, on a road case |
| `ch04_grounds` | The festival grounds | 36x24 | `wasteland` | `ch04_strip` | W -> strip; S -> lot; N -> backstage (wristband); NW -> Side Stage; NE -> Main Stage | by hospitality, in the shade |
| `ch04_lot` | Lot C | 30x18 | `wasteland` | `ch04_lot`, low | N -> grounds | no |
| `ch04_backstage` | The staging area | 24x14 | `backstage` | `ch04_backstage` | S -> grounds; W -> Side Stage wings; E -> Main Stage wings | on the bench, at the cold end |
| `ch04_side_stage` | The Side Stage | 24x16 | `backstage` | none, then per scene | E -> backstage; S -> grounds | no (checkpoint at the steps) |
| `ch04_main_stage` | The Main Stage | 32x20 | `backstage` | `ch04_main_stage` | W -> backstage; S -> grounds | no (checkpoint at the monitor) |
| `ch04_apartment` | Phoenix's apartment (a copy) | 16x14 | `interiors` | `ch04_bajonka`, then none | cutscene and solo only | the end-of-chapter save, on top of the fridge |

Seven. Every map lists `"encounters": { "rate": 0, "pool": [] }`: on-map enemies only. Every map names a
`battleBackground`: `strip`, `grounds`, `lot`, `backstage`, `side_stage`, `main_stage`, and the apartment keeps
`apartment`. The three outdoor maps carry the map `fieldStatus` MELTING on Phoenix (`phoenix_melt`, shipped in
Chapter 2), under the condition `!flags.ch04_watered`.

### `ch04_strip` 48x16

A dusty street that climbs left to right: neon, awnings, advertising blimps on the `over` layer. The comic's
"Texas-asteroid sun" is the light (call 2).

- **The hill.** The road is three tiles wide between stalls. Diego's amp is an object the band drags: in CS4-01
  it is on screen, and after it the amp is carried in the follower line behind Diego (`gait_diego`,
  `diego_amp`).
- **Two chokepoints.** Feral Scooters in pack hunter loops (`behavior: patrol`), `ch04_scooters` at the first
  switchback and `ch04_scooters_ambassador` at the second. They cannot be walked around.
- **The brisket truck.** A rusted Vanguard transport tank with a service window: QUANTUM BRISKET. The shop
  `ch04_brisket` (Items). It also sells the gas can for THE LOT.
- **A dead end under a blimp's shadow**: the optional fight `ch04_ad_blimp`.
- **The hilltop.** A `trigger` three tiles wide in front of the gate: CS4-02. The gate is closed until
  `ch04_signed`: "BRACKET ENTRANTS ONLY. SEE A SCOUT." *(new)*
- Signs: KEEP THE WASTELAND WEIRD (TM). *(new)* / LOADING DOCK: SEE MAP. THE MAP IS SPONSORED. *(new)*

### `ch04_grounds` 36x24

The hub. Dust, cable ramps, a velvet rope that goes nowhere.

- **The merch row** along the west fence: the shop `ch04_merch_row` (Items).
- **Kurt's table**, beside the public copy of the bracket board: unstaffed, an honor box, one shirt size (the
  bible's). Script `ch04_kurt_table`. The shirt: "One size. It is a tarp." *(new)* The honor box takes $5 for the
  DISQUALIFIED: EXCESSIVE TONNAGE sticker (`flags.ch04_tonnage`). A crate of records with no labels. If the band
  holds the Mystery 7-inch: "There is a gap in the crate the width of one record." *(new)* Nothing else is said.
- **Hospitality.** A tent with a cooler and an attendant who reads wristbands (script `ch04_hospitality`, under
  Sidequests). The save point is in its shade.
- **Two chokepoints**: `ch04_checkers` at the cable ramp and `ch04_hype` at the backstage fence.
- **The Line**, optional, wrapping the east side: `ch04_the_line`.
- **The public board.** A chalk copy of the bracket. The painted one is backstage.
- Doors: backstage needs `bracket_wristband`. The Side Stage door opens on `ch04_sawRig`. The Main Stage door
  opens on `ch04_midpoint`. The lot gate is open from the start, and the flatbed is empty until `ch04_midpoint`.

### `ch04_lot` 30x18

A parking lot at dusk. A flatbed and a sky, again. A generator on the tailgate with a fuel gauge the player can
read. A chalk running order on a sandwich board. The last line: "LAST SLOT: HELD. EVERY YEAR." *(new)* Nobody
says for whom (call 22). The lot's crowd is twelve people and all of them are in other bands. THE LOT is under
Sidequests.

### `ch04_backstage` 24x14

Over-air-conditioned and heavily branded. A sleek bench. Cable runs taped in straight lines.

- **Alibi** on the bench with the osmium guitar and a microfiber cloth. After CS4-08 he answers once: "Ten
  minutes is a measurement. Not an invitation." *(new)*
- **Salamander** on a folding chair in the corner, wrapping a patch cable around his wrist (anim
  `salamander_wrap`). Interact: "He is looking at the carpet. The carpet is winning." *(new)* He has no lines in
  the chapter.
- **Greg** by his rig. The rig is `obj_greg_rig`, two frames, and on the second the bass's body rises and
  falls one pixel. It is never mentioned: no line, no interact text about it, no emote. The interact text for
  the rig is about the amp: "A clean amp. Every knob at noon." *(new)*
- **Alibi's riser.** His drum machine rig, the Rhythm Array (call 12), and beside it something under a dust
  cover. Interact, the cover: `insert` `obj_xxx666_plate`, "A serial plate, where the cover rides up. XXX-666."
  *(new, brief)* Phoenix: "My brain thinks we should not lift that." *(new)* Sets `flags.ch04_sawRig`.
- **The bracket board**, painted. Script `ch04_board` (Cutscenes).
- **The monitor**, a screen on a flight case that shows the Main Stage. It starts CS4-13.

### `ch04_side_stage` 24x16

The small room. A low stage, a floor for sixty, a front row already holding ponchos. The judges' table for this
round is a folding table at the back with one chair that matters. The stage steps carry [Take the stage].
After the round: two instruments on stands, two amps still on, and a silver wristband on one amp
(`flags.ch04_sessionBand`).

### `ch04_main_stage` 32x20

The big room. Two risers face each other across a velvet-roped pit, A on the north wall and B on the south
(call 14). The judges' table is on a platform on the east side with a glowing red button. The crowd is scouts
in silver and festival-goers in linen. The glass the Tall Guitarist drinks from glows.

### `ch04_apartment` (a copy)

A copy of `apartment`, so that the shipped map and the tests of three chapters are not touched (as `ch03_van`
was). It has three states by flag: the day of the sequence, scorched (`ch04_kaboom`), and the night
(`ch04_thumb`). The kitchen is the linoleum strip at the top right: the counter, the fridge, and a loose
floorboard at the counter's foot. The kitchen table stands on the threshold's far side. The room is laid out as it
is in `apartment`, tile for tile. Only what is loose differs. Scorched: black linoleum, cabinet doors on one hinge (`over` layer), the fridge door on
the floor, a crater two tiles wide. Pete sleeps in the crater at night. The sofa has scorch marks. The guitar
case is by the sofa.

## Cutscenes

Format: numbered steps, EventRunner commands in short form. `say X` is `{"say": ..., "who": X}`. Portraits are
named where they are not the default. `tip` is the beige onboarding window. Every `blackout` is Bajonka's.
CS4-03 to CS4-05 have none: in that sequence she is on screen, by Lucky's word.

### CS4-01 `ch04_start` (chapter entry) Toon 2

1. `camera fade out`. `set` `state.chapter = 4`, `flags.ch4Started`, `vars.ch04SaveBase`.
2. `card` lines CHAPTER 4, BATTLE OF THE BANDS, pattern `space`, sprite `van_map` crossing.
3. `caption` "TWENTY-NINE DAYS LATER". *(new)* Lucky does not correct it (Fourth wall).
4. `teleport` `ch04_strip`, the foot of the hill. `music ch04_strip`. `camera pan` up the street and back: the
   blimps, the brisket tank, three scooters crossing in formation.
5. `say narrator` "South by South-Wasteland. A festival that ate a bazaar." *(new)*
6. Lucky and Diego are on either end of Diego's amp. `move` both three tiles uphill, slow. `sfx` scrape.
   `emote lucky …`. `emote diego …`.
7. `sfx phone_buzz`. `insert` `obj_phone`, pages: THE TOWERS, UNIT 4 / RENT DUE, $2,112 / BALANCE, $4 /
   EVICTION IN 24 HOURS. The last page is the comic's.
8. `deadline` label EVICTION, value 24 HOURS.
9. `say phoenix portrait:phoenix_melting` "My brain thinks I am evaporating. My brain thinks that is the smaller
   problem." *(new)* Toast, `tip`: "MELTING. Phoenix loses a little every round out here. Shade and water stop
   it."
10. `say diego` "We just have to find the loading dock, man." *(new)* Control.

### CS4-02 `ch04_scout` (the hilltop trigger) Toon 2 to 1

1. The band stops. `spawn scout` from the right, stepping into the amp's path. `sfx` a chime.
2. `say scout` "Whoa! Stop the metrics! Look at this organic grit! You guys are fully un-optimized! I love it!"
3. `say diego` "Uh... thanks, man. We're just trying to find the loading dock for the battle of the bands."
4. `move scout` one tile, beside Diego. `say scout` "I can streamline that journey, brother. I'm scouting raw IP
   for the Main Stage. We need authentic, un-synergized noise to pivot our demographic."
5. `fieldStatus lucky sheet:lucky_rage`. `move lucky` between them.
   `say lucky portrait:lucky_rage` "We don't care about your demographic pivot. We just need to know if the
   prize money is real."
6. `insert` `obj_coupon_holo`. `say scout` "Oh, the ROI is massive! The grand prize is a fully validated,
   non-transferable corporate coupon. Good for exactly one standard month's rent at any Vanguard-approved
   housing sector."
7. `say phoenix` "My brain thinks that is the most beautiful thing I have ever seen."
8. `say scout` "Just sign right here to enter the bracket. Fast-track your synergy."
9. `say lucky` "Whatever. If it pays Phoenix's rent, we'll play."
10. `insert` `obj_clipboard_holo`, the fine print scrolling in small type. `say diego` "Hold up, man. What's
    this clause about an 'Acoustic Embargo'?"
11. `say scout` "Standard industry protection! By accepting the prize, you legally agree to a thirty-day
    non-compete gag order. You can't play, broadcast, or synthesize music for a month, or the coupon is voided
    and the Vanguard repossesses your organs!"
12. `sfx` the stylus on the ground. `camera shake`. `say lucky portrait:lucky_rage` "A month?! Without playing?
    I'll literally melt! That's a death sentence for my soul!"
13. `say phoenix portrait:phoenix_melting` "Lucky... my landlord is going to change the locks tomorrow morning."
14. A beat: `wait 900`. `fieldStatus lucky sheet:lucky_dull` (a new palette variant: a flat, resolute pink).
15. `choice`: **[Sign it]**; [Read it], `disabled`, hint "Diego already did."; [Slap it], `disabled`, hint
    "Tomorrow morning." Both hints *(new)*.
16. `sfx scribble`. `say lucky portrait:lucky_dull` "Fine. We'll do it. Let's go sell out."
17. `give bracket_wristband` (toast: "Got the Bracket Wristband. TALENT, UNSIGNED. It is gray."). `give
    embargo_terms`. `set flags.ch04_signed`. `despawn scout` (he walks off pointing at someone else).
18. `blackout`: the save point is on a road case by the gate when the lights come up. `save`.
19. `caption` "MEANWHILE". *(new)* `run ch04_usurper`.

### CS4-03 `ch04_usurper` Toon 1

1. `card` lines PRINCESS BAJONKA, VS. PETE (the Chapter 10 brief's seed), pattern `linoleum` (new: a kitchen
   floor), no sprite.
2. `teleport` `ch04_apartment`, `fade: false`. `music` null. A speaker on the milk crate plays something soft and
   acoustic, in the game's own voices, and it is not named (call 5).
3. Shannon is in the armchair with her boots up, cleaning a blaster (`shannon_chair`, new anim
   `shannon_clean`). Pete stands in the middle of the room, facing a blank patch of wall. `sfx` bark, three
   times, at nothing.
4. `say shannon` "Good boy, Pete. You keep an eye on that wall." She throws a treat. It bounces off his head.
   He does not look.
5. `camera pan` up to the top of the kitchen cabinets. Hidden in the deep shadow there, Bajonka is watching
   them (`bajonka_ops`, `crouch`). Her eyes are two glowing slits. They narrow.
6. `say narrator` "The disrespect is palpable." *(new; the comic's panel note)* `music ch04_bajonka`.
7. `tip` "You are management. Arrows move, a tap turns. Confirm acts. Cancel rolls." *(new)*
   Control passes to Bajonka (Solo, under UI and presentation).

### CS4-04 `ch04_counter_offensive` (the sequence) Toon 2

Bajonka is on screen and the player moves her, from the top of the cabinets to under the kitchen table. This
is Lucky's exception to "Nobody sees Bajonka do anything", and no part of it is a `blackout`. It is for the
player. Nobody in the room sees any of it (call 6). She makes no sound and has no line.

**Her moves.** All of them are there from the first second.

| Input | Move | What the player sees |
|---|---|---|
| Arrows | Trot | Low and fast, one and a half times the band's walk. No footsteps |
| Cancel | ROLL | A shoulder roll, two tiles the way she faces. It goes under the table, under the counter's overhang and under a glance |
| Confirm at the counter, the sofa's back or the armchair | VAULT | One paw down, over, and a landing with no sound |
| Confirm at the cabinet wall | CLIMB | Two wall kicks to the top of the cabinets. Confirm at the edge up there is DROP: a three-point landing, head down, then up |
| Confirm at nothing | FORM | A strike, a second strike and a spinning back kick, on three presses. It does nothing. It is very good |

**Seven objectives, in order.** An arrow bobs over the next one. A later one answers with a dull click.

| # | Where | What she does | Result |
|---|---|---|---|
| 1 | The back edge of the cabinet tops | DROP. She slips silently down the back of the cabinets into the kitchen | She is behind the counter |
| 2 | The loose floorboard | She nudges it aside with her nose (`nose_nudge`). `sfx` wood, then foam. `say narrator` "A loose board. Under it, foam. In the foam, Vanguard ordnance, itemized." *(new)* Then `gear_up`: she ties on a tiny tactical headband with both paws | `set ch04_stash`. The headband stays on |
| 3 | The stash, then the marked tile at the counter's end | Her paws lift out a dull green curve, delicately (`paws_extract`). `insert` `obj_claymore`: FRONT TOWARD ENEMY. She carries it in her teeth and sets it down facing the room. `sfx` a heavy click | `set ch04_mineSet` |
| 4 | The centre of the kitchen floor | She sits with the wire strippers in her mouth and the toy between her paws. Three presses: strip, strip, twist (`splice`). `sfx squeak`, very small, on the third. `say narrator` "One detonator wire. One squeaky toy, neon pink, deeply chewed. Spliced." *(new)* | `set ch04_spliced`. She is carrying the toy |
| 5 | Any of the three middle linoleum tiles | She sets the toy down where she stands (`vars.ch04_toyTile`). `sfx` a soft rubber tap | `set ch04_toySet` |
| 6 | The kitchen threshold, one jamb and then the other | An emitter on each (`carry`, `set_down`, twice). `sfx` a rising whine | A thin red line across the doorway. `set ch04_armed` |
| 7 | Under the kitchen table | ROLL in. She turns to face the room and goes still | CS4-05 |

- **Shannon's glance.** Every nine to fourteen seconds Shannon looks up from the blaster: `emote shannon ?`
  for one second, and she turns her head to the room (`look_right`). Then the yellow lies on the floor for
  two seconds: a wedge from her chair to the right, nine tiles deep and as wide as it is deep, that stops at
  anything solid. It crosses the lounge and goes through the kitchen threshold. Behind the counter and under
  the table are out of it, because she cannot see there. If the cone lands on Bajonka and she is not in a ROLL, she is sitting
  (`sit_plain`): tongue out, no headband, whatever she carried under her. Shannon sees the dog who lives here,
  on the linoleum. The first time, `say narrator` "A dog is sitting on the linoleum. That is all there is to
  see." *(new)* The glance ends and she is back at work. The objective under way starts over, and
  `vars.ch04_seen` counts. Nothing else happens. There is no way to fail before the boot.
- **Pete** has no cone. He is facing the wall. FORM within one tile of him stops the last kick a pixel from
  the mop. He does not notice. `say narrator` "Not like this." *(new)*, once.
- **Treats.** Now and then Shannon throws another treat. It bounces off Pete's head and arcs into the lounge.
  A FORM kick while it is in the air within two tiles sends it back into the bag on the arm of the chair
  (`vars.ch04_treats`). Shannon does not count her treats. A treat that lands stays where it landed.
- **Looking.** Confirm facing a thing gives its line. Pete: "Pete is watching the wall. The wall has not
  moved." and then "Pete barks at the wall. The wall is winning." Shannon, from behind the armchair: "Shannon
  cleans the same part twice." The armchair: "The armchair was not hers a month ago." A treat on the floor:
  "The treat is still on the floor. Pete has not found it." The wall: "It is a wall." All *(new)*.
- A player who puts the pad down: after 40 seconds idle she runs FORM once, slowly, by herself.

### CS4-05 `ch04_friendly_fire` Toon 2

1. Control is off. Bajonka is under the table, facing the room, her body tense (`tense`). `move pete` toward
   the kitchen, slow, the mop bouncing.
2. He reaches the threshold. `wait 500`. `move pete` one tile: his paws go over the red line. `sfx` nothing.
   The line does not break. `emote pete ♪`.
3. He stops beside the toy, on whichever tile it is. `wait 3000`. Her ears go up and her eyes widen
   (`ears_up`). The game counts the three seconds with three `tick` sounds.
4. A dust mote crosses (`spawn obj_mote`, drifting). `face pete` away. `move pete` to the fridge. He sniffs the
   fridge door. Under the table she slumps (`slump`).
5. `move shannon` to the threshold, arms up. `say shannon` "Hey Pete, you hungry? Let me grab" (cut off by her
   own boot).
6. `anim shannon shannon_kick`: one boot leaves her foot. It lands on the toy, on whichever tile it is.
   `word squeak`, small, at the toy. `wait 400`.
7. `word kaboom`, `fill`, `shake 1200`, `sfx roof_boom`; in its `then`: `set flags.ch04_kaboom`, `refresh`.
8. The word lifts on the scorched kitchen. The fridge door is on the floor. Shannon is black with soot:
   `sprite shannon shannon_soot`. `emote shannon …`. `sfx` a cough.
9. Pete sits beside the crater. `anim pete pete_wag`.
10. Under the table, Bajonka slowly drags a paw down her face (`facepaw`, four frames, 1200 ms). The headband
    slides off with it.
11. `say narrator` "Management has never lost before." *(new)* `wait 600`. "Management does not lose. This is
    filed as PENDING." *(new)*
12. `camera fade out`. `teleport` `ch04_strip`, the gate. `music ch04_strip`. `party heal`. `say narrator`
    "The band has been standing at the gate the whole time. It counts as rest." *(new)* Control. The gate is
    open. Saving restores AMP only, so this is the one full rest between the Strip and the opening round.

### CS4-06 `ch04_gate` (`ch04_grounds.onFirstEnter`) Toon 1

1. A Wristband Checker scans the gray band. `sfx validate`. `say checker` "Talent. Unsigned. Enjoy your
   access to the areas you have access to." *(new)*
2. `deadline` value 21 HOURS.
3. `say diego` "Everybody here has a lanyard, man. Even the lanyards have lanyards." *(new)*
4. `say sticky` "CLANK." He leaves a line of syrup across the cable ramp. A crew member looks at it.
5. Control. Toast, `tip`: "Tier 2 is open on the PRACTICE page."

### CS4-07 `ch04_waiting_room` (`ch04_backstage.onFirstEnter`) Toon 1

1. `camera pan` across the room: the bench, the chair in the corner, the riser. `music ch04_backstage`.
2. The band comes in dusty. `sfx tin_clank`: Sticky, behind them.
3. `say alibi` (he does not look up) "I see the local biological hazard has arrived. Try not to track your
   slime onto the cable runs."
4. `fieldStatus lucky sheet:lucky_rage`. `emote lucky !`. Before Lucky can answer, CS4-08 starts.

### CS4-08 `ch04_nice_bassist` Toon 1

1. `move greg` to Lucky, two bottles of water in hand. He offers one and holds out a fist.
2. `say greg` "Hey. I'm Greg. I play the root notes. Good to see you guys made the bracket."
3. `fieldStatus lucky clear`. `say lucky` "...Thanks?" `sfx` a fist bump. `give water` (one).
4. `say greg small:true` "Really dug the footage of you guys at that library show. The telepathic vegetable
   argument? Brilliant stagecraft. Very disruptive."
5. `face phoenix` toward Greg's rig. `wait 1400`: a beat too long. On the stand the bass rises and falls.
   Nothing marks it. `say phoenix` "My brain thinks that's a nicer bass than mine." *(new, brief; canon, Lucky)*
6. `say alibi` "Greg. Focus. We are executing a precision audio schematic in ten minutes. Stop socializing with
   the variables."
7. `move greg` back to his rig, unbothered. He nods at Lucky on the way.
8. `anim alibi alibi_stand`: he lifts the osmium guitar with one hand. `sfx` the floor. `face alibi` toward
   Sticky. `say alibi` "You brought a defective custodial unit as a rhythm section. You aren't playing music.
   You're just generating friction."
9. `say sticky` "CLANK."
10. `say lucky` "We'll see how the judges score the friction, Alibi."
11. `set flags.metGreg`. `deadline` value 18 HOURS. Control. TWO WATERS can be taken from Greg now.

### `ch04_board` (interact, the bracket board, backstage) Toon 1

`insert` `obj_bracket`, pages, in order:

1. OPENING ROUND, SIDE STAGE: SLIME MONSTERS FROM OUTER SPACE v. THE POOPOOPEEPEE MAN.
2. GREAT BIG THING CRAWLING ALL OVER ME: BYE (SPONSOR'S DISCRETION). *(new)*
3. KURT BREEZESTEIN, DISQUALIFIED (EXCESSIVE TONNAGE). *(new, brief)*
4. From `ch04_roundOne`: THE POOPOOPEEPEE MAN, DISQUALIFIED (SANITATION). *(canon, Lucky)* The paint is wet.
5. THE FOURTH STATE, DISQUALIFIED (DETONATION). `say narrator` "This line is paint, and older than the board's
   other paint. Somebody puts it up every year." *(new, brief)* Nobody in the band says anything.
6. THE ROOT CANALS, WITHDREW. BASS: DALE NIXON. *(new)* The first read: `give credit_ch04`, `set
   flags.ch04_linerNotes`. Phoenix: "My brain thinks Dale Nixon would have stayed." *(new)*
7. A flyer pinned to the frame, with tabs: NOT ON THE BRACKET? LOT C. AFTER DARK. BRING GAS. *(new)* [Take a
   tab]: `give tab_the_lot`, `set flags.ch04_lotTaken`.

### CS4-09 `ch04_side_stage` (`ch04_side_stage.onFirstEnter`) Toon 1

1. `camera pan` to the stage. A man at the mic with his arms wide, saying nothing yet. A bassist beside him.
   Behind them a guitarist and a drummer in clean shirts, standing very straight.
2. `say narrator` "The front row has brought ponchos." *(new)*
3. `say session_guitar small:true` "The flyer said 'vocal jazz'." *(new)* `say session_drums small:true` "The
   flyer said 'paid'." *(new)*
4. `say earl` "Yep." *(new)* It is the only thing he says before the fight.
5. Control. The stage steps: [Take the stage] / [Not yet].

### CS4-10 `ch04_round_one` ([Take the stage]) Toon 2

1. `save auto`. `set flags.ch04_roundOneStarted`. `move` the band onto the stage's other half.
2. `say announcer` "Opening round. Side Stage. Judges, at your leisure." *(new)* At the back, a tall man in a
   chair does not look up.
3. `say ppp` "Rock and roll got clean. Somebody has to bring poopoo and peepee back to rock and roll."
   *(canon, Lucky)*
4. `say phoenix` "My brain thinks nobody should ask a follow-up question." *(brief)*
5. `say lucky` "One, two, three, four!" `battle ch04_bring_it_back`, `onLose: gameover`.

### CS4-11 `ch04_sanitation` Toon 1

1. After the rewards: `word bzzzzt`, small, at the back table. `say announcer` "The judges thank the
   poopoopeepee man. The judges ask that the front row be checked." *(new)*
2. `say ppp` "Thank you. You've been a beautiful audience. You were all in great danger." *(new)* He leaves
   through the crowd, shaking hands. He is happy.
3. `camera fade` out and in (a plain fade, since nobody here is Bajonka): the stage after. Two instruments on
   stands. Two amps, still on. No guitarist. No drummer. `set flags.ch04_roundOne`.
4. Earl is coiling cables, over-under, correctly. Interact, from here to the end of the chapter: "Yep." *(new)*
5. `say phoenix` "My brain thinks there were four of them." *(new)* `say diego` "They had a vibe of leaving,
   man. The whole time." *(new)*
6. `give poncho` (toast: "Got the PONCHO. Taken from the front row. It is dry."). With `vars.ch04_listDepth ==
   8`: `give sticker_greats` (toast: "Got the sticker ONE OF THE GREATS.").
7. `deadline` value 14 HOURS. `teleport` `ch04_backstage`. The board has its new line (wet paint).
8. `save`. `set flags.ch04_midpoint`. Control.

### CS4-12 `ch04_tall_guitarist` (`ch04_main_stage.onFirstEnter`) Toon 1

1. `camera pan` across the room to the velvet rope and the table. `music ch04_main_stage`.
2. `say narrator` "The judges' table. One chair matters." *(new)*
3. The Tall Guitarist: very tall, gray, a suit that was expensive before somebody distressed it on purpose. He
   drinks something that glows.
4. `move sponsor` to his ear. `say sponsor small:true` "The next two acts test very differently. One is
   optimal. One is... organic." *(new)* The Tall Guitarist looks at the ceiling.
5. `say narrator` "He looks like a man who played basements for five dollars and has not paid for a meal in
   twenty years." *(new; the comic's panel note)*
6. `set flags.ch04_sawJudges`. `deadline` value 9 HOURS. Control. The wings are roped until the monitor.

### CS4-13 `ch04_monitor` (interact, the monitor, backstage) Toon 1

1. `choice` [Watch] / [Not yet]. [Watch]: `save auto`.
2. `insert` `obj_monitor`, three frames: Great Big Thing Crawling All Over Me walks out. Alibi is rigid.
   Salamander is nearly on the floor. Greg waves at somebody.
3. `say diego` "Their aura is very confusing. It feels like a math test and a dentist appointment at the same
   time."
4. `sfx` a button. `music ch04_quantized`: a brutally heavy, perfectly quantized beat.
5. `say announcer` "Final round. Head to head. Slime Monsters from Outer Space, stage B." *(new)*
6. `say lucky` "We're B." *(new)* `say phoenix` "My brain thinks we have always been B." *(new)*
7. `teleport` `ch04_main_stage`, riser B. `battle ch04_great_big_thing`, `onLose: gameover`, `onWin: run
   ch04_ruling`.

### CS4-14 `ch04_ruling` Toon 1

The fight's last event is Alibi stepping to the mic (Battles). This scene is what follows.

1. `music` drops to drums and bass. A jagged speech balloon over Alibi: `insert` `obj_lyric_balloon`. It is
   black bars, eleven lines of them, with three words left readable: "MEDICALLY", "HER" and "ANNUALLY" *(new)*
   (call 15).
2. `say narrator` "The lyrics are graphic, medical, and specific about one person at the judges' table's
   former wife." *(new; the comic's panel note)*
3. The crowd is frozen: every crowd sprite on frame 0. `music` volume 0.2.
4. The Tall Guitarist lowers the glass. He does not look angry. He looks tired. `anim tall_guitarist
   tg_button`.
5. `word bzzzzt`, `fill`, `sfx zap`. `music` null. What is left is the dry click of Salamander's strings:
   `sfx` click, four times, slowing.
6. `say tall_guitarist` "Kid. I pay seventy thousand credits a month in alimony specifically so I don't have
   to think about that woman."
7. `say alibi` "The lyrics were engineered to simulate maximum transgressive friction. It is the optimal
   abrasive authenticity."
8. `say tall_guitarist` "It's tacky. And it's boring. Get your cables off my stage."
9. `move greg` to Alibi; a hand on his shoulder. `say greg` "It's cool, man. We'll get 'em next time. Let's hit
   the merch table."
10. `give word bzzzzt` (toast: "Learned the word BZZZZT."; `tip`: "BZZZZT cancels a move an enemy has
    announced."). `set flags.alibiBuzzed`. `run ch04_load_in`.

### CS4-15 `ch04_load_in` Toon 2

1. Riser A is empty. A crew in white gloves waves the band across. `move` the band over the pit, Diego's amp
   last. A line of grease follows it across the floorboards. `emote crew !`, three of them.
2. Lucky walks Sticky to the drum riser. Syrup on the stool. `sfx` a slow drip.
3. Diego plugs in. He gives the table a small wave. `say diego` "Hey man. Sorry about your divorce."
4. `wait 1200`. The Tall Guitarist takes a long sip. `sfx` ice.
5. `save auto`. `set flags.ch04_fingerStarted`. `music` null.
6. `say lucky` "One, two, three, four!" `say sticky` "CLANK." (on five).
7. `battle ch04_the_finger`, `onLose: gameover`, `onWin: run ch04_approval`.

### CS4-16 `ch04_approval` Toon 1

1. The crowd is moving. `say narrator` "The scouts do not know how to market it. They are nodding anyway."
   *(new; the comic's panel note)*
2. `say tall_guitarist` (to the sponsor) "It's a mess. But it's loud, and they aren't singing about my
   ex-wife."
3. `anim tall_guitarist tg_thumb`: one hand, one thumb, lazy. `set flags.ch04_thumb`.
4. He tosses something. `sfx` a clatter by Diego's pedals. `give rent_coupon` (toast: "Got the Rent Coupon. One
   standard month. Non-transferable.").
5. `move greg` past Lucky with a gig bag. A fist. `say greg` "Good set. 13/8 is a bold choice for this market."
   `sfx` a fist bump.
6. `camera pan` to the exit. Alibi, a small leather ledger, a pen click. `insert` `obj_ledger`, pages:
   ANOMALOUS DATA / with `vars.alibiNotes > 0`: "Library: {var:alibiNotes} deviations logged." *(new)* /
   "Slime/Robot variable yielded unexpected positive result. Recalibrate margin of error." `sfx book_slide`: he
   snaps it shut. `set flags.ch04_ledgerSeen`.
7. `deadline` value 6 HOURS. `caption` "THAT NIGHT". *(new)* `run ch04_warzone`.

### CS4-17 `ch04_warzone` Toon 2 to 1

1. `teleport` `ch04_apartment` (night), the door. `music` null. `sfx door`.
2. The room: scorched walls, cabinet doors hanging, the crater. Pete is asleep in the middle of it. The save
   point is on top of the fridge. She was there before the door opened. She is looking at Pete.
3. `move phoenix` straight through the wreckage to the sofa, eyes on the chip and the phone. Nothing in the
   room gets a look.
4. `move diego` two tiles, stepping over a cabinet door. `say diego` "Huh. Did we leave a window open?"
5. Shannon is asleep in the armchair, still sooty, under a blanket. Interact later: "She is asleep in notes."
   *(new)*
6. `run ch04_transaction`.

### CS4-18 `ch04_transaction` Toon 1

1. `sfx validate`. `insert` `obj_phone`, pages: a green bar filling (four frames) / COUPON REDEEMED. RENT
   ACCOUNT SETTLED. EVICTION CANCELLED. `take rent_coupon`.
2. `deadline` label EVICTION, value CANCELLED. `set flags.evictionCancelled`. `set flags.ch04_watered` (the
   melting is over).
3. One more page: COUPON PROCESSING FEE. *(new)* `moneyTick` to 4, label PROCESSING. `say narrator` "It leaves
   four." *(new)*
4. `sprite phoenix phoenix_puddle` on the sofa. `say phoenix portrait:phoenix_tired` "My brain thinks I'm going
   to sleep for a week."
5. `move lucky` to the other end of the sofa. `fieldStatus lucky clear`: pastel. A long breath: `emote lucky
   …`.
6. `deadline` null. Control, in the apartment only. The door says: "Not tonight." *(new)* The guitar case by
   the sofa is the only thing with a prompt that matters.

### CS4-19 `ch04_panopticon` (interact, the guitar case) Toon 1 to 0

No gag here and no aside. Lucky does not talk to the machinery in this scene.

1. `choice` **[Pick it up]**. There is no second option and no cancel.
2. `anim lucky lucky_guitar_lap`: the unplugged laser guitar across their knees. Their fingers come down on the
   fretboard. No sound.
3. On the sofa, one gray eye forms in the puddle. `say phoenix small:true` "Lucky..."
4. `wait 1500`. `say narrator` "No drones at the window. No lock on the guitar. Only the contract." *(new; the
   comic's panel note)*
5. `wait 2500`. Pete snores: `sfx` snore, twice. Nothing else.
6. `anim lucky lucky_case_close`. `sfx` a latch. `sfx` a latch.
7. The battle command window draws itself in the middle of the screen, Lucky's, with no fight under it
   (`commandWindow`, under Engine extensions). The cursor is on RIFF. RIFF goes gray. The reason line under it:
   "The contract." *(new)* `set flags.embargo`.
8. The window closes. System text, one line at a time, in the save prompt's face: RENT VOUCHER: VALID. /
   ACOUSTIC ANOMALIES: 0. / DAY 1 / 30.
9. `deadline` label EMBARGO, value DAY 1 / 30.
10. Lucky leans back and looks at the ceiling. `wait 2000`.
11. `caption` "END OF ARC 1". `caption` "NEXT: THE ACOUSTIC EMBARGO".
12. `set flags.ch4Complete`. `save` prompt "INITIAL HERE TO END CHAPTER 4". `nextChapter`.

### Sidequest scripts

**THE LOT** (`ch04_lot_*`). The tab is on the bracket board (`ch04_board`, page 7). The flatbed is live from
`ch04_midpoint`.

1. `ch04_lot_enter` (`ch04_lot.onFirstEnter`): `camera pan` over the flatbed, the generator, twelve people.
   `say narrator` "The bands that missed the bracket. A flatbed and a sky, again." *(new, brief)*
2. The woman running the board (`npc_lot_boss`, a type: a clipboard made of a pizza box): "No prize. No judges.
   No coupon. You get the slot the generator gives you." *(new)* With no tab she says: "It's by flyer." *(new)*
3. The generator: `say narrator` "FUEL: about eight songs' worth of turns." *(new)* With a `gas_can`: [Top it
   off] / [Not yet]. `take gas_can`, `set flags.ch04_lotGassed`.
4. The tailgate, [Play] / [Not yet]: `say lucky` "One, two, three, four!" `battle ch04_the_lot`.
5. Won: `ch04_lot_won`. "The generator coughs on the last chord and holds." *(new)* `give chops 1` to Lucky,
   Phoenix, Diego and Sticky. `give sticker_lot_c`. `inc vars.crowdBank 15`. `set flags.ch04_lotDone`.
   `say diego` "Nobody scored that, man." *(new)* `say lucky` "Yeah." *(new)* Lucky is pastel for the walk back
   to the gate, and only for that.
6. The fuel ran out: `ch04_lot_dry`. "The generator stops. The set ends where it ends. Twelve people clap."
   *(new)* `inc vars.crowdBank 5`, once. `set flags.ch04_lotFuelOut`. The tab stays open: another gas can and
   the tailgate offers [Play] again.

**TWO WATERS** (`ch04_waters_*`). From `metGreg`.

1. Greg, backstage: "Hey, could I ask a thing? The rhythm section's dry. Hospitality rations by wristband, and
   mine says SIGNED, which gets sparkling. Sal can't do bubbles. Two flat waters. No rush." *(new)* [Sure] /
   [Later]. `give tab_two_waters`, `set flags.ch04_watersTaken`.
2. `ch04_hospitality` (the tent). The attendant reads the band's wrist. Gray: "TALENT, UNSIGNED. One flat water
   per act, per day." *(new)* `give water`, once (`flags.ch04_rationed`). Asked again: "Per act." *(new)*
3. The second water has two sources.
   - After the opening round a silver wristband hangs on an abandoned amp on the Side Stage: `give
     session_wristband` (`flags.ch04_sessionBand`). The attendant: "SESSION. One flat water per player." She
     looks for the player. "...Per wristband." *(new)* `give water`.
   - The brisket truck sells ARTISANAL HYDRATION for $9. It is a flat water.
4. With two `water`, Greg: `take water 2`. "Two. You're the best. Sal says thanks." Salamander has not moved.
   *(new)* "Take one of mine. You look evaporated." *(new)* `give sparkling_water`. `set flags.ch04_watersDone`,
   `flags.ch04_watered` (Phoenix stops MELTING for the rest of the chapter).
5. A band that drank the first water has to find two more. The game does not warn about it.

**LINER NOTES.** `credit_ch04` is page 6 of `ch04_board`. Its second spot, for a save that missed it, is
Chapter 5's to place.

### Shop and save scripts

- **`ch04_brisket`** (the truck) and **`ch04_merch_row`** are `shop` commands (Items).
- **Save points.** The road case at the gate, hospitality's shade, the backstage bench, the top of the fridge.
  Each one opens the Chapter 3 save prompt, initials a due BAJONKA page first, and offers TINKER once in the
  chapter (`flags.ch04_tinkered`: the Strat's next step, by Chapter 3's mechanism).
- **Resuming.** `ch04_strip_enter`, `ch04_backstage_enter` and `ch04_apartment_enter` read the retry flags:
  a game closed in the sequence resumes on top of the cabinets with the objectives done kept; a retry of the
  opening round skips CS4-10 to the count-in; a retry of THE FINGER skips CS4-15 to the count-in.
- **Solo saves.** The sequence has no save point. The checkpoint before it is the gate's.

## Battle additions

Everything here extends `src/engine/battle/`. The model stays synchronous: every press is collected by the
scene and handed to the model in the action, the way `timing` and `taps` are.

### Dodges

The first defensive input in the game. An enemy move with `"dodge": "<grid>"` opens a press for each band member
it is about to hit, one hit at a time.

- The scene shows the lamp, the incoming hit as an object crossing the stage toward its target, and the
  target's name. The player presses confirm once per hit.
- The scene judges the press on the move's grid and passes `dodges: [0 | 1, ...]` in the enemy's action. The
  model does not roll: a dodged hit misses, with the text the move gives for it, and an undodged hit lands as
  it would have.
- TIMING: AUTO dodges every hit, as it lands every timed riff. WIDE doubles the window.
- A member who is TUNING, STUCK or DAZED cannot dodge. A member who is HIDING is not hit.
- Two grids ship in this chapter: `swing` and `offgrid`. Both are below.

### Swing

The poopoopeepee man's song is in four with `swing: true`: the eighths are long, short. The second eighth of
each beat sits two thirds of the way through it.

- **The late window.** `BeatClock.judgeSwing(mode)` judges a press against the back third of the nearest beat:
  the target is two thirds through, and the window is the TIMING setting's (90 ms either side on NORMAL, 180 on
  WIDE).
- **Clean misses.** A press inside the on-the-beat window is the wrong answer and the game says so: "Too
  clean." *(new)*
- **Earl is the tell.** The song's bass voice plays the root on every swung eighth and nothing else, at a level
  the mix keeps. The lamp gains a low pip that lights on each of Earl's notes. He never drops a bar, in the
  song data or in the fight.
- **Offense swings too.** In this fight every timed riff (GUITAR SWING) is judged on the late window, so the
  player has three rounds of hitting late before anything is thrown at them.

### Volleys and syllables

A move with `"volley": { "count", "words", "pow", "freq" }` throws that many word objects, one per swung
eighth, each at a random standing member, each with its own dodge. The words are his: SHOO-BE-DOO, BIP, ZAZ,
SKEE-BOP. They are drawn as `word_<id>` objects that cross the stage in an arc and, dodged, go past and land in
the wings.

- **Sticky knocks them down.** Before a volley is thrown, Sticky removes one syllable from it for free ("CLANG.
  One SKEE-BOP leaves the air." *(new)*) and one more for every grid accent he has landed since the last
  volley, three more at most. He is not timing it. His thirteen lands inside the phrase where it lands.
- A volley emits one `volley` event the scene plays as a single sequence, with the dodge presses inside it.

### IMMINENT

A `bar` in place of HP (`"bar": { "id": "IMMINENT", "start": 30, "max": 100 }`), using Chapter 3's bars. The
script owns what moves it. Numbers are under Battles.

### The list

A chain of `model.prompt` calls, which exist. Each answer is logged, and the depth reached is written to
`vars.ch04_listDepth` by the script when the fight ends. Under auto-advance the prompt picks [That's enough]
after the first name unless a test sets `__slime.chooseIndex`.

### Quantized, four ahead

An enemy with `traits.quantized` has no AI rows. It has a `"schedule": [skill id, ...]` that loops, and the
SETLIST shows its next four moves in order beside its name (`model.planFor(enemy, 4)`, extending Second
Opinion's plan). The schedule never slips: a turn lost to STUCK, DAZED or READING is a step skipped, and the
next step comes on time.

### Off the grid

The `offgrid` dodge, for a quantized move. His hit lands on a quarter note. The band is on thirteen.

- The lamp shows both: Sticky's thirteen steps with the five accents, and under them four marks where Alibi's
  quarters fall in the same bar.
- **The dodge** is a press on any of Sticky's accents that is not on one of the four marks, inside the bar the
  hit lands in. The first accent of the bar is on his downbeat and does not count. Text, dodged: "{name} is not
  where four is." *(new)*
- A press on one of his marks is the wrong answer: the hit lands and is a crit. "On the grid. That is his
  grid." *(new)*
- **It needs a drummer in thirteen.** With no standing member who has `traits.grid13`, there is nothing to
  stand on and no dodge is offered: "Nobody is counting thirteen." *(new)*

### The cycle judge

An encounter with `"judge": "cycle"` asks for a press on every band action that makes a sound: STRUM, a riff, a
NOISE word, a Sync. After the target is chosen the scene waits up to two bars, as a timed riff does, and passes
`cycle: 'on' | 'clean' | 'off'`.

- **on**: inside the window of one of Sticky's five accents. The first accent counts.
- **clean**: inside the window of a quarter note in four that is not an accent. The lamp shows the four marks,
  as in phase 1.
- **off**: neither.
- A grid riff (Thirteen-Eight, Math Rock) is judged by its own five taps: each landed accent is an `on`.
- TUNE, ITEM, TALK and BAJONKA make no sound and are not judged.
- TIMING: AUTO is always `on`.
- The model applies the action as it always would. What the judgment means belongs to the script
  (`onCycle(model, actor, action, result)`).

### Strikes

`model.setStrikes(n)` draws up to three X lamps on the judges' table (`{ type: 'strike', n }`). The script
decides what lights one and what three mean.

### BZZZZT

A NOISE word, Punk 2 (`docs/PROGRESSION.md`). It cancels one enemy's telegraphed move: a lock is broken, a
planned step on a quantized schedule is struck through, and a move with `"reach": true` (the button) is
withdrawn. Against an enemy with nothing announced it is gray: "Nothing to cancel." *(new)* It does no damage.
It is learned in CS4-14, so it is in the band's hands for THE FINGER and not before.

### Statuses

| Status | Effect | Source |
|---|---|---|
| UNPLUGGED | RIFF and NOISE are closed for one round. STRUM still works, quietly: it is judged but worth half | the button |
| ON HIS BACK | the first PHYS hit on him each round misses (FLAT, renewed every round) | Salamander |
| CALIBRATED | the holder's next Quantized Strike targets whoever has done the most damage this fight | Alibi |
| WRONG COLOR | ITEM is closed for two rounds: "That wristband does not get items." *(new)* | Wristband Checker |
| MELTING | as shipped (Chapter 2) | the outdoor maps |

OUT OF TUNE is as shipped, and in THE FINGER it is good (Battles).

### Locked commands, with the reason

`flags.embargo` closes RIFF for every member in every fight, with the reason "The contract." It is set by the
last scene of this chapter, so no fight in Chapter 4 is fought under it. It is built here because the stinger
shows it and Chapter 5 opens on it. The lock comes from the save, not from an encounter: `buildBattle` reads
`STATE_LOCKS` (a table of `{ flag, cmd, reason }`).

### BAJONKA

The Chapter 3 rules stand. What this chapter adds is each fight's answer.

- **The chokepoints and the optional fights**: as in Chapter 3. Scooters and drones are stacked. A lone enemy
  is served.
- **`ch04_bring_it_back`**: Earl and the session players are fixtures. He is served. His question:
  "Is that a dog? Does the dog want to be in the front row?" *(new)* READING, he loses his next announcement.
  IMMINENT does not move that round. Earl looks at the paper, then at the floor.
- **`ch04_great_big_thing`**: Salamander can be stacked. Alibi is served: "Is that a canine? Dogs are not in
  the schematic." *(new)* His schedule loses that step. Greg is not a target for her either: "She will not. He
  brought waters." *(new)* The Rhythm Array is a fixture.
- **`ch04_the_finger`**: the Sponsor can be stacked. The Tall Guitarist is served, and he reads it: "I've signed
  worse." *(new)* If he was reaching, the reach is withdrawn.
- **`ch04_the_lot`**: as an ordinary fight.
- She is at the apartment all day and she is also here. The game does not explain it (call 7).

### Who is on stage

Lucky, Phoenix, Diego and Sticky, all controlled, in every fight. Nobody is benched. The battle song is the
encounter's own `music`, else `battle_138`, since Sticky is always on stage.

## Battles

Numbers are starting points. Each fight is simulated in the build the way `docs/DESIGN.md` simulated the hub,
and the targets below are the acceptance test: an ordinary fight costs 15 to 30% of the party's HP pool and
lasts two to four rounds. The targets are met without BAJONKA. Enemy records, moves and scan lines are under
Enemies. Tuning targets are `docs/PROGRESSION.md`'s row for Chapter 4: ordinary enemy HP about 360, enemy ATK
about 21.

**The Strip, two chokepoints.** `ch04_scooters` (three Feral Scooters, 30 XP, $9) and
`ch04_scooters_ambassador` (two Feral Scooters and a Brand Ambassador, 30 XP, $9). Phoenix starts each one
MELTING. The first teaches nothing new. It is there so the player meets the pack rule before the hill gets
narrow: a scooter hits harder for every other scooter standing.

**The grounds, two chokepoints.** `ch04_checkers` (two Wristband Checkers, 35 XP, $11) and `ch04_hype` (a Hype
Drone and two Brand Ambassadors, 35 XP, $11).

**`ch04_ad_blimp` THE AD BLIMP (optional).** One enemy, 64 px, HP 620, in the dead end on the Strip. It
cannot be reached by PHYS until it is brought down: a NOISE hit or a crit on the crash makes it SAG for a
round. Its banner changes every round and the banner is its next move. 35 XP, $14. It drops a Festival Lanyard.
BAJONKA serves it: "The blimp has been served. It is reading at altitude." *(new)*

**`ch04_the_line` THE LINE (optional).** One enemy, 64 px, HP 560, a mood enemy: forty people waiting for
brisket. It can be fought or talked to: PATIENCE, 80.

| State | It says | Fits | Diego says | Misses, and its answers |
|---|---|---|---|---|
| THE WAIT | "We have been here since the first blimp." | LISTEN, 40 | "That's a long time to stand, man." | FIX "There's a truck with no line." / "That truck has no LINE for a REASON." JOKE "Is it quantum?" / "We do not KNOW. That is the POINT." |
| THE FRONT | "Nobody has ever seen the front." | STAY, 40 | "We'll hold your spot, man. Go look." | CUT "We're with the band." / "Everyone is with a band." CHEER UP "It's probably worth it." / "It is NOT." |

All *(new)*. Its `leave`: "The Line goes to look at the front. It was a second line." 35 XP either way. $14 if
it is beaten, and a Quantum Brisket if it is talked down.

**`ch04_bring_it_back` MID-BOSS: THE POOPOOPEEPEE MAN, "Bring It Back".** Lucky, Phoenix, Diego and Sticky.
`noFlee`. Losable. Punk starts at 50. Music `ch04_bring_it_back`, swung. Background `side_stage`. The count-in
is CS4-10's last line.

The one rule: **the bar is the only filthy thing in the fight.** Nothing gross is shown, said in detail or
drawn. The whole fight is the threat.

- **Who is across the stage.** THE POOPOOPEEPEE MAN (48 px, the only target). EARL MAN on bass, a fixture who
  never acts. Two SESSION PLAYERS, guitar and drums, fixtures who never act. At the back, as `watchers`: the
  front row, and the Tall Guitarist at a folding table.
- **IMMINENT** starts at 30. He has no HP. Scan: "My brain thinks that bar is not a health bar. My brain does
  not want to know what it is." *(new)*
- **His turn, every round: an announcement.** IMMINENT +25. The lines are detail-free and in order, all
  *(new)*: "Front row. You know what's coming." / "Rows two and three. You are not safe either." / "It is going
  to happen. It is going to happen to all of you." / "It is IMMINENT."
- **Hitting him** does not hurt him. Each hit that lands interrupts him: IMMINENT -3, -6 on a late crit, and
  never more than -6 in a round. He cannot be stopped. He can be slowed by a round. At 100 nothing moves the bar.
- **The room reacts**, once a round, as stage effects. The stage bar CROWD starts at 60 and falls 8. A poncho
  opens in the front row, then an umbrella. The Tall Guitarist's chair goes back one tile
  (`{ type: 'stage', fx: 'chairBack' }`). The session players each step one tile toward the wings
  (`fx: 'inch'`). Earl does not move.
- **At 100.** His next turn is the breath. Text: "He takes the biggest breath in the game." *(brief)* The
  music stops. The screen holds for a full bar. The front row is entirely poncho. Then he scats: a volley on
  the `swing` grid, flawless and fast. Chorus one is six syllables at NOISE 85. As far as he is concerned this
  is the thing he promised. Text after it: "That was it. That was the whole thing." *(new)* IMMINENT falls to
  40 and starts again.
- **Tips**, beige. Round 1: "He swings. The crash is late in here. Hit on the back of the beat." On the first
  breath: "Dodge on the back of the beat. Earl's bass is where it is." After a clean miss: "Too clean. Later."
- **TALK.** Every line answers the one before it, so there is nothing to ask until he has scatted. Before the
  first chorus TALK is gray: "Nothing to ask yet, man." *(new)* After it: `say ppp` "That was scat. I told you I
  was bringing poopoo and peepee back." *(new)* TALK opens with one entry, ASK. On each turn he has until somebody
  asks, he says "Poopoo. Peepee. Scat. I am bringing all of it back." *(new)* and IMMINENT goes up as before.
- **The joke**, when Diego asks. One TALK plays all of it, so nobody's turn gets in the middle:
  - `say diego` "How are those connected?" *(new)*
  - `say ppp` "I don't know what one has to do with the other. I do both." *(brief)*
  - `say ppp` "All the rock and roll greats were into scat." *(new)*
  - `say diego` "Which greats, man? Like, of days gone by. Who was into scat?"
  - `say ppp` (no pause) "Ella Fitzgerald."
  - A beat. Nobody moves. `wait 1400`.
  - `say diego` "That's a jazz singer, man."
  - `say ppp` "One of the greats."
  - `say phoenix` "My brain thinks he's technically correct and I hate it."
  - He is so pleased somebody asked that he loses his place in the form. IMMINENT empties to 0.
- **The list.** `prompt` **[Keep asking] / [That's enough]**, after every name. Each name is said with the
  same reverence as the first. Each one strikes his next turn off the SETLIST, so the player watches him run
  out of turns.
  1. "Ella Fitzgerald." (already said)
  2. "Louis Armstrong."
  3. "Cab Calloway."
  4. "John Lennon." `say diego` "Okay. That one's rock and roll, man." `say ppp` "They all are. 'Come
     Together.'" Nobody notices that he answered the question.
  5. "Scatman Crothers." Earl looks at the floor (`anim earl earl_floor`).
  6. "Scatman John." `say phoenix` "My brain thinks he's just reading names with the word in them now."
  7. "Dave Matthews." *(canon, Lucky)* `say diego` "That was a bus, man." *(new)*
  8. "GG Allin." `say diego` "That one's not a jazz singer, man." `say ppp` "Same thing." `say earl` "Yep,
     that's the list."
  The names are names he says. None of them appears, none gets a line, and none gets a picture.
- **The end.** [That's enough] at any point, or the eighth name: the judges' buzzer. `sfx zap`. -> `win`. He
  bows.
- **If nobody asks.** The choruses come round again and get longer: eight syllables at NOISE 90, then ten at
  120. After the third Diego asks on his own, and the same exchange plays. "Diego cannot not ask." *(new)* The
  fight always ends on the list.
- **The crowd comes back.** The round banks `30 + 2 x depth` into `vars.crowdBank`, where depth is the
  number of names heard, 1 to 8. That is 32 to 46, which is more than CROWD lost.
- **Loss.** The band is down. `onLose: gameover`. The retry is the checkpoint at the steps.
- Reward: 110 XP fixed, $25 (a per diem, in an envelope marked OPENING ROUND). PONCHO and the sticker are
  CS4-11's.
- **Tuning** (level 14, 200 simulated fights a case, NORMAL). A player who dodges half of chorus one loses
  about 8% of the band's HP pool and wins in six rounds by asking. A player who dodges nothing and never asks
  takes three choruses, about 80% of the pool with Diego healing, and wins when Diego asks. A band at level 13
  that dodges nothing and does not heal loses in the third chorus about one time in twenty. On EASY that band
  wins. With TIMING: AUTO nothing lands.

**`ch04_great_big_thing` BOSS, PHASE 1: GREAT BIG THING CRAWLING ALL OVER ME, "Four".** Lucky, Phoenix,
Diego and Sticky. `noFlee`. Losable. Punk starts at 40. Music `ch04_quantized`, 120 BPM, in four, and the lamp
keeps its own thirteen (`strict`, as shipped). Background `main_stage`. The judges are `watchers`.

The one rule: **he hits where four is. Do not be there.**

- **ALIBI** (48 px, HP 3600, DEF 26, `quantized`). His schedule loops, and the SETLIST shows the next four:
  1. QUANTIZED STRIKE: 88 damage to one member, exactly, always (the Chapter 10 kit's number). `dodge:
     offgrid`. Dodged, it is 0.
  2. PRESSURE: NOISE 30 on everyone. It cannot be dodged. "Music is math and pressure." (Chapter 3's line)
  3. CALIBRATE: no damage. He is CALIBRATED, and his DEF rises 10% for the fight, three times at most.
  4. QUANTIZED STRIKE.
- **SALAMANDER** (32 px, HP 320, ON HIS BACK). Fill: three PHYS hits at POW 35 on random members, each `dodge:
  offgrid`. Cable Wrap: one member gets TEMPO DOWN for two rounds. He is not quantized. He crawls.
- **GREG** holds the root. He is `offMenu`: "He is being very nice about it." *(new)* He never attacks. His
  note is the tell for the four marks under the lamp, the way Earl's was for the swing.
- **THE RHYTHM ARRAY** is a fixture on Alibi's riser. It is where the four comes from.
- **Sticky is the floor the band stands on.** While he stands the band can dodge. Alibi's CALIBRATED strike
  goes to whoever has done the most damage, and on most bands that is not Sticky. If Sticky drops, pick him
  up first.
- **Tips**, beige. Round 1: "His hits land on four. Sticky's accents are not on four. Dodge on an accent."
  On the first wrong press: "That was his beat. Press on Sticky's."
- **Lines.** Round 2, `say alibi` "Your drummer is thirteen errors per bar." *(new)* / `say sticky` "CLANK."
  Alibi at two thirds: "Recalculating." *(new)* The first dodge: `say greg small:true` "Oh, nice." *(new)*
- **The end is not a knockout.** When Alibi falls to 35% of his HP, or at the end of round 9, whichever comes
  first, his next turn is not on the schedule. The SETLIST shows it in red: THE LYRIC. Text: "Alibi steps to
  the microphone. He has calculated what this room needs." *(new)* -> `win`, with no sting (`noSting`), and
  CS4-14 plays. Salamander does not have to be down.
- **Loss.** The band is down. `onLose: gameover`. The retry is the checkpoint at the monitor.
- Reward: 150 XP fixed, $0.
- **Tuning** (level 14 to 15). A player who dodges half of what can be dodged reaches the lyric in seven or
  eight rounds with about 45% of the pool gone. A player who dodges nothing gets there too, with Diego and the
  Hotdish working, because Punk 3 saves one of them, once. It costs that player well over half of the pool. A player on
  every dodge loses only what PRESSURE takes: about 20%.

**`ch04_the_finger` BOSS, PHASE 2: THE JUDGES' TABLE, "Thirteen".** Lucky, Phoenix, Diego and Sticky, with
the HP and AMP phase 1 left them and a Challah's worth back (the band is healed 20% in CS4-15). `noFlee`.
Losable. Punk starts where phase 1 left it. Music `band_monsters_138`: the band's own "Monsters" re-barred in
thirteen (the title is never said). Background `main_stage`. `"judge": "cycle"`.

The one rule: **loud, not right.**

- **THE TALL GUITARIST** (48 px, at the table). He has no HP and no bar of his own. Hits on him do nothing:
  "He does not have health." *(new)* The bar on the table is THE FINGER, 0 to 100.
- **The gag**, on the first action that targets him (Fourth wall): `say lucky` "Where's your health bar?" /
  `say tall_guitarist` "I don't have health. I have taste." *(brief)*
- **What fills it** (`onCycle`). An `on` action adds to THE FINGER by how loud it is: STRUM 5, a riff 7, a
  NOISE word 9, a Sync 12, and a grid riff 3 for each landed accent. Punk 2 multiplies it by 1.25 and Punk 3
  by 1.5. A member who is OUT OF TUNE adds 2 more: "It's a mess." *(new)*
- **What drains it.** A `clean` action takes 6: "Clean. He has heard clean." *(new)* TUNE takes 4, and it still
  restores AMP: tuning up is the most professional thing the band can do, and he has been at a table with
  professionals all day. The end of every round takes 3: "His attention drifts to the glass." *(new)*
- **What does nothing.** An `off` action. It is loud and it is nowhere.
- **Damage numbers still show.** The band's hits show the damage they would have done, in gray, and it goes
  nowhere. The HUD never fakes a number.
- **His turns.** He Sips (nothing). He Checks His Watch (one member, TEMPO DOWN). And on rounds 3, 7 and 11
  he **Reaches for the Button** (`reach`): the SETLIST shows BZZZZT against his next turn. If THE FINGER has
  risen 12 or more between the reach and that turn, his hand goes back to the glass. If not: `word bzzzzt`, an
  X lights on the table, the loudest member this fight is UNPLUGGED for a round, and THE FINGER loses 10.
- **BZZZZT.** The band's new word cancels his reach. Text: "Lucky buzzes the buzzer." *(new)* `say
  tall_guitarist` "...Huh." *(new)* It works every time the band has the Punk for it.
- **THE SPONSOR** (32 px, silver suit, at his ear). HP 240. Once every two rounds he Whispers: THE FINGER -5,
  "The sponsor says something about demographics." *(new)* He can be beaten, stacked or talked to: METRICS, 60.

| State | He says | Fits | Diego says | Misses, and his answers |
|---|---|---|---|---|
| THE DECK | "This act does not map to a vertical." | ASK, 30 | "What's your vertical, man? Like, you. Personally." | AGREE "We're pretty horizontal." / "That is not a FORMAT." EXPLAIN "It's thirteen-eight." / "Can it be twelve?" |
| THE BAND | "I had a band. We had a logo." | STAY, 30 | "Play us the logo, man." | FIX "Start it again." / "With what QUARTER?" JOKE "Was it silver?" / "...It was chrome." |

  All *(new)*. His `leave`: "The sponsor hums four bars of something. He goes to find a bass player." Sets
  `flags.ch04_sponsorTalked`.
- **Mercy.** After round 5, if THE FINGER is under 25: `say greg` (from the wings) "It's the lurch, man. Lean
  on the lurch." *(new)* From then on the count is printed over the lamp and the window widens one step
  (`model.gridMercy`).
- **Phase lines.** At 35: `say narrator` "One finger. Against the glass. Nearly in time." *(new)* At 70: the
  crowd sprites start to nod, out of phase with each other. `say tall_guitarist` "It's a mess." *(the comic's
  first half; the rest is CS4-16's)*
- **Win.** THE FINGER at 100: the tap. One impeccably manicured finger on the crystal, on the accents, for a
  full bar. -> `win`. The sting plays in four, as it has since Chapter 3. `vars.crowdBank` gains 40, plus 5
  for each X that never lit, plus 5 if no action all fight was `clean`: 40 to 60.
- **Loss.** Three X's: `say tall_guitarist` "Thank you. Next." *(new)* Or the end of round 14 with the bar not
  full: the same line. Or the band is down, which nothing here is trying to do. `onLose: gameover`. The retry
  is the checkpoint before the count-in.
- Reward: 130 XP fixed, $0, the rent coupon (CS4-16).
- **Tuning** (level 15, NORMAL). A player on three accents in five, who never tunes and uses the word on one
  reach, fills the bar in nine to ten rounds with one X. A player on every accent fills it in four or five.
  A player who presses on the beat, the way every earlier chapter taught, is at zero after five rounds, gets
  Greg's line, and with the mercy rule wins about three times in four by round 14. On EASY the round's drain
  is 1 and that player wins. With TIMING: AUTO it plays like the second case.

**`ch04_the_lot` THE LOT (optional, the jammy fight).** Two Parking Enforcement and a Tow Drone against the
whole band, on the flatbed. Punk 1. Music `band_hunger`, the song from the other flatbed. Background `lot`.
`noLose`. BAIL is gray: "Not this one." *(new)*
- **FUEL** is a stage bar: 8, falling 1 at the end of every round. A gas can makes it 11. At 0 the generator
  stops, the amps stop with it and the fight ends (`ch04_lot_dry`).
- Every riff is free while there is fuel: "Nobody is selling anything." *(new)* It is the one fight in the
  chapter with no rule to learn, on purpose.
- Parking Enforcement writes citations (the band loses $3 a hit, and gets it back when the writer falls). The
  Tow Drone hooks a member (STUCK).
- Reward: 40 XP, $0, and **one jammy** each for Lucky, Phoenix, Diego and Sticky, the sticker LOT C, and 15
  crowd.

**Loss handling.** `onLose: gameover` on every losable fight. Game Over offers TRY AGAIN from the newest of: a save
point, the checkpoint at the Side Stage steps, the checkpoint at the monitor, or the checkpoint before THE FINGER.

## Party and progression

### Levels and XP

The shipped save starts Chapter 4 at level 13 with 926 XP (Sticky at 12, pinned to Lucky's level from the first
win). Level 14 is 1,040, level 15 is 1,220, level 16 is 1,415 and level 17 is 1,625.

| Where | XP | Running | Level |
|---|---|---|---|
| The Strip, two chokepoints | 60 | 986 | 13 |
| The grounds, two chokepoints | 70 | 1,056 | 14 |
| The poopoopeepee man | 110 | 1,166 | 14 |
| Great Big Thing Crawling All Over Me | 150 | 1,316 | 15 |
| The Judges' Table | 130 | 1,446 | 16 |
| Optional: the Ad Blimp, the Line, THE LOT | 110 | 1,556 | 16 |

520 XP on the critical path: 390 scripted and 130 ordinary. PROGRESSION's row says 555 and a full clear at 18.
The shipped curve from Chapter 3 is a little under the table, so a full clear ends at 16 here, 69 XP short of
17 (call 39). Everything is paid as `fixedXp`.

### Jammies and PRACTICE

- One jammy a level: three on the critical path. THE LOT pays one more to each member. The shipped save starts
  with four unspent (Sticky five).
- **Tier 2 opens.** `practice.json` already says `"opens": 4`. This chapter writes the tier 2 nodes into the
  data: two a branch, for the branches that exist in Disc 1. Costs, effects and names are PROGRESSION's, as
  written. A tier 2 node costs two jammies and needs a tier 1 node on its branch.

| Member | Branch | Node | What the build needs |
|---|---|---|---|
| Lucky | GUITAR | Loud, Not Right (8) | `hitPct: 70`, `sureAtToon: 2` |
| | | Drop Tune (7) | `freq: ["HIGH", "LOW"]`: the better of the two against the target |
| | VOICE | Inner Truth (8) | `moodPow`: POW by Lucky's look (pastel 170, dull 190, magenta or bruised 220) |
| | | Hum (0) | `target: all`, `ampGain: 3`, `silent` |
| | SLIME | Mach 2 (6) | `selfStatus: TEMPO UP`, +6 Punk |
| | | Biomass (7) | `selfHealPct: 30`, `shed` |
| Phoenix | BASS | Sub Drop (8) | `target: all`, `strips: ["TEMPO UP"]` |
| | | Security Deposit (6) | a prompt for $0 to $5; POW 60 a dollar; `moneyCost` |
| | BRAIN | Time Signature Change (6) | a two-name pick on this round's SETLIST; `model.swapOrder` |
| | | Officially (8) | every status on everyone ends |
| Diego | STRAT | No Solo (8) | `target: all`, POW 140 +40 for each bandmate who has acted this round |
| | | Rhythm Guitar | passive: Lucky's GUITAR riffs +15% while Diego stands |
| | VIBES | Heavy Aura (6) | one enemy ATK -25%, three rounds |
| | | Brothers (7) | `bandStatus: TEMPO UP`, two rounds |
| | TALK | Sorry About Your Divorce (8) | an enemy loses its buffs and, half the time, its next turn |
| | | Math Test (7) | OUT OF TUNE and TEMPO DOWN on one enemy |
| Sticky | 13/8 | Lands On Its Feet | passive: once a fight a killing hit leaves him at 1 HP |
| | | Polyrhythm (7) | his attack repeats at the end of the round at half POW |
| | ADHESIVE | Smother (6) | POW 120 and DEAF, `silent` |
| | | Stomp (6) | POW 160, `silent` |
| | WORKSHOP | Baker's Dozen | passive: every thirteenth item used is not used up (`vars.itemsUsed`) |
| | | Duct Tape (5) | the next hit on one ally is absorbed |

  Sorry About Your Divorce is named for a line the chapter says. The node can be bought before Diego says it.
  DEAF is new: a DEAF enemy cannot be TALKed to and its NOISE moves miss, for two rounds.
- In THE FINGER, Loud, Not Right is the best riff in the game and Hum is the worst.

### What the chapter gives for free

- **BZZZZT**, the word, in CS4-14.
- **Playing late.** Not a node. The player has it, and Chapter 10 asks for it again.
- **Bajonka, playable.** Fixed moves and no level, as PROGRESSION says. Nothing she does is on the PRACTICE
  page.
- Nothing is taken until the last scene, and what is taken there is RIFF.

## Enemies

Stats are HP / ATK / DEF / SPD. Scan lines are Phoenix's and all *(new)*.

| id | Name | Size | Stats | Moves | Notes |
|---|---|---|---|---|---|
| `feral_scooter` | Feral Scooter | 32 | 300 / 28 / 12 / 19 | Ram (PHYS 70); Pack Hunt (PHYS 44, +14 for each other scooter standing); Idle Beep | weak LOW. `dog: false` (it has no voice). Scan: "My brain thinks it is rentable. My brain thinks it resents that." |
| `brand_ambassador` | Brand Ambassador | 32 | 360 / 27 / 14 / 12 | Free Sample (heals an ally 60); Synergize (PAIRED on an ally); Lanyard Whip (PHYS 85) | Scan: "My brain thinks the smile is load-bearing." `dog`: "Is that a dog? Is the dog an influencer?" |
| `wristband_checker` | Wristband Checker | 32 | 400 / 34 / 20 / 9 | Scan (telegraphs Deny); Deny (PHYS 130); Wrong Color (PHYS 80, WRONG COLOR on its target) | `armored`. Scan: "My brain thinks we have access to the areas we have access to." |
| `hype_drone` | Hype Drone | 32 | 280 / 30 / 10 / 16 | Sponsored Message (NOISE 65, all); Drop the Beat (NOISE 95; `ampLoss: 3`) | `traits.loud`. weak HIGH. `dog: false` |
| `ad_blimp` | The Ad Blimp | 64 | 860 / 36 / 16 / 6 | Banner: NOW LEASING (DEF up); Banner: LIMITED TIME (TEMPO UP); Banner: ACT NOW (NOISE 110, all); Drift (PHYS 130, under the banner YOUR AD HERE) | aloft: PHYS misses until SAG. The banners run NOW LEASING, YOUR AD HERE, ACT NOW, LIMITED TIME, YOUR AD HERE, ACT NOW |
| `the_line` | The Line | 64 | 700 / 32 / 18 / 4 | Shuffle Forward (PHYS 110, all); Hold My Spot (heals 40); Sigh (ATK down on one) | `talk`: PATIENCE, tag `mood` (Diego needs no node) |
| `ppp_man` | THE POOPOOPEEPEE MAN | 48 | bar: IMMINENT; ATK 37 | Announce; The Breath; the choruses | `boss`. No HP. Scan under Battles. The name plate is 15 columns, so it reads POOPOOPEEPEE |
| `earl_man` | EARL MAN | 32 | none | none | `fixture`, `offMenu` (not on the cursor). Scan: "My brain thinks he has heard the list." |
| `session_guitar`, `session_drums` | SESSION PLAYER | 32 | none | none | `fixture`, `offMenu`. Scan: "My brain thinks that shirt has never been to a show." |
| `alibi_boss` | STEVEN ALIBI | 48 | 3600 / 24 / 26 / 10 | schedule: Quantized Strike, Pressure, Calibrate, Quantized Strike | `boss`, `quantized`. Scan: "My brain thinks he hits for eighty-eight. My brain thinks he has always hit for eighty-eight." |
| `salamander` | SALAMANDER | 32 | 320 / 19 / 12 / 15 | Fill; Cable Wrap | ON HIS BACK. Scan: "My brain thinks he is playing lying down. My brain is a little jealous." |
| `greg_stage` | GREG | 32 | none | Root Note (no effect) | `offMenu`. Scan: "My brain thinks that is a very nice bass." Nothing about the bass is said beyond that |
| `rhythm_array` | THE RHYTHM ARRAY | 48 | none | none | `fixture` |
| `tall_guitarist` | THE TALL GUITARIST | 48 | none | Sip; Check His Watch; Reach for the Button | `boss`. No HP. Scan: "My brain thinks he does not have a number. My brain does not like that." |
| `sponsor` | THE SPONSOR | 32 | 240 / 16 / 12 / 11 | Whisper | `talk`: METRICS |
| `parking_enforcement` | Parking Enforcement | 32 | 380 / 21 / 16 / 11 | Citation (PHYS 55, `moneyLoss: 3`); Boot (STUCK) | `holds` |
| `tow_drone` | Tow Drone | 32 | 300 / 22 / 12 / 15 | Hook (PHYS 65, STUCK); Beep Beep Beep (NOISE 45, all) | `dog: false` |

No potato enemies. Nothing in the chapter is a person the band should feel good about hitting except the
Checkers, and they are in armor.

## Items, equipment, shop

**New items.**

| id | Name | Effect | Price | From |
|---|---|---|---|---|
| `water` | Flat Water | heals 30 HP, cures MELTING | ration; $9 at the truck as Artisanal Hydration | Greg; hospitality; the truck |
| `sparkling_water` | Sparkling Water | heals 30 HP and 6 AMP | not sold | Greg, for TWO WATERS |
| `quantum_brisket` | Quantum Brisket | heals 50% of max HP. "It is and is not tender." | $14 | the truck; the Line |
| `gas_can` | Gas Can | THE LOT's fuel, +3 | $6 | the truck |

**New key items.** `bracket_wristband` (gray: TALENT, UNSIGNED), `session_wristband` (silver, optional),
`embargo_terms` ("Thirty days. No playing, broadcasting or synthesizing. Organs." It stays through Chapter 5),
`rent_coupon` (given and taken in the chapter), `credit_ch04`, `tab_the_lot`, `tab_two_waters`.

**New equipment.** On budget for level 16 is ATK +13 and DEF about +6.

| id | Name | Slot | Who | Bonus | Price | Line |
|---|---|---|---|---|---|---|
| `demo_model` | Demo Model | instrument | Lucky | ATK +13, HIGH | $78 | "DEMO. NOT FOR RESALE. It is for resale." |
| `endorsement_bass` | Endorsement Bass | instrument | Phoenix | ATK +14, LOW | $78 | "Somebody was paid to hold it once." |
| `clean_combo` | Clean Combo | rig | Lucky, Phoenix, Diego | AMP +4; always hits; crits only on the beat | free: the other amp still on at the Side Stage after the opening round | "Two speakers." |
| `smoker_cab` | Brisket Smoker Cab | rig | Lucky, Phoenix | AMP +6; STRUM gives 1 more AMP | $66 | "It was a smoker. It is a cab. It is still a smoker." |
| `festival_lanyard` | Festival Lanyard | wear | Lucky, Phoenix, Diego | DEF +6 | $26 | "ACCESS: SOME." |
| `poncho` | PONCHO | wear | Lucky, Phoenix, Diego | DEF +3 | not sold | "Taken from the front row. It was never needed." |
| `sticker_greats` | ONE OF THE GREATS | sticker | | the wearer's timed riffs also land up to 60 ms late | reward | all eight names |
| `sticker_lot_c` | LOT C | sticker | | the wearer starts every fight with +10 Punk | reward | THE LOT |
| `sticker_tonnage` | DISQUALIFIED: EXCESSIVE TONNAGE | sticker | | damage +15%, SPD -2 (PROGRESSION's) | $5, the honor box | Kurt's table |

All names and lines are *(new)* except PONCHO and the two stickers the brief and PROGRESSION name.

- **Gear layers.** The Demo Model, the Endorsement Bass and the Smoker Cab get `<sheet>__<item id>` layers on
  Lucky's and Phoenix's battle sheets, where instruments and rigs show. The lanyard and the PONCHO get them on
  the map and battle sheets both. The PONCHO is yellow and has no hood: all three of Lucky's eyes show. Diego
  wears either with his plain sprite, as he does Chapter 3's turtleneck.
- **Shops.** `ch04_merch_row`: Demo Model, Endorsement Bass, Brisket Smoker Cab, Festival Lanyard, Jumper
  Cables, Hotdish, Lighter, Coffee, Tupperware. `ch04_brisket`: Quantum Brisket, Artisanal Hydration, Gas Can,
  Rebar Corn Dog.
- **Money.** The band arrives with $4. The critical path pays $65 ($40 from four chokepoints and the $25 per
  diem). A full clear pays $93. So a full clear affords one instrument and a critical path affords the rig or
  nothing much: the slice's weed-or-bass choice, again. Whatever is left falls to $4 in CS4-18.
- **TINKER**, once, at a save point: the Strat's next step (ATK +2 over Chapter 3's).

## UI and presentation

- **The deadline tag** reads EVICTION: 24 HOURS and is stepped by the script at six beats (24, 21, 18, 14, 9,
  6), then CANCELLED, then nothing, then EMBARGO: DAY 1 / 30. It is a label. Nothing the player does moves it
  (call 3).
- **The lamp** gains three things: the low pip for the tell (Earl in the opening round, Greg in phase 1), the
  swing mark (a notch two thirds through each beat), and the four marks under the thirteen.
- **A dodge** draws the incoming hit as an object and a ring on the target that closes on the window. The ring
  is the same ring for both grids. Only the lamp differs.
- **THE FINGER** is drawn on the judges' table and not in the enemy window: a glass, a hand and a bar that
  fills along the table's edge. The X lamps are beside it.
- **Lucky's color.** Magenta when the Scout touches Diego. Dull pink from the signature to the backstage door
  (`lucky_dull`, a look, not a status). Magenta for one line at Alibi. Pastel after Greg's fist bump, as the
  comic has it. Pastel on the sofa. Lucky is never bruised or pale in this chapter: nobody gets to them.
- **Phoenix** is `phoenix_melt` outdoors and a puddle on the sofa. The eye that forms in the puddle is one
  frame.
- **Dueling risers.** In `ch04_great_big_thing` the audience row is a second stage: enemies with
  `traits.riser` stand on a drawn riser B (`BattleBackground` `main_stage` has both). Lucky's rule holds: the
  band is across the top, the other side is below, the windows are under them.

### Solo: Bajonka

How the player is Bajonka. This is the one place the game shows her act, by Lucky's word (Decided by Lucky,
1). The mode is general. The exception is not: `tests/data.test.mjs` lets exactly one map carry it.

- A map can carry `"solo": { "sheet": "bajonka_ops", "start": {x, y, "level": "high"}, "speed": 1.5,
  "moves": ["roll", "vault", "climb", "drop", "form"], "objectives": [...], "watchers": [...] }`. While a
  script has set `flags.solo_<map>`, the player entity is drawn from `sheet`, the band does not follow, and
  the menu key is closed.
- **Moving.** Arrows, at one and a half times the band's walk, with no footstep sound. She is 16x16 and takes
  the map's ordinary collision. The cabinet tops are a second walkable strip (`level: high`), reached by CLIMB
  and left by DROP.
- **Cancel is ROLL**: two tiles the way she faces, 240 ms. A tile flagged `low` (under the table, under the
  counter's overhang) can only be entered by a ROLL. A ROLL is not seen by a watcher.
- **Confirm is whatever she faces**, in this order: the current objective, a VAULT edge, the CLIMB wall, a
  thing to look at, and FORM if there is nothing. No window opens. The move plays.
- **Objectives** are a list in order: `{ "id", "at", "anim", "presses", "carry", "script", "set" }`. An arrow
  bobs over the current one. `presses` is how many confirms it takes (the splice takes three). `carry` puts
  something in her teeth until it is set down, and closes ROLL, VAULT and CLIMB while she has it. A later
  objective answers with a dull click and nothing else. Each objective has a `hint`, a few plain words shown
  at the foot of the screen with the keys under them ("NEXT: Nose open the board" / "Z act  X roll"). It is
  the game talking to the player, not anyone in the room, so she stays silent.
- **Watchers.** An NPC with `"glance": { "every": [9000, 14000], "tell": 1000, "hold": 2000, "cone": {...} }`
  shows its tell and plays its `look` animation, then the cone's tiles are tinted for the hold. The cone is
  `{ "dir", "range" }`: a wedge from the watcher's tile, as wide as it is deep, cut by line of sight against
  the map's solid tiles and leaving out the `low` tiles. A list of tiles also works, for a dev room. If the player is on a tinted tile and not in
  a ROLL, `onSeen` runs. The first tell comes with a tip (`warn`): "She turns to look. Stay out of the
  yellow, or roll." *(new)* In this chapter `onSeen` is the sit: `sit_plain`, the objective under way starts
  over, `vars.ch04_seen` goes up by one. There is no fail state in this chapter's use.
- **`bajonka_ops`** is a new sheet beside `bajonka`, which is not touched: the trot four ways, `crouch`,
  `roll`, `vault`, `climb`, `drop` (the three-point landing), `nose_nudge`, `gear_up`, `paws_extract`, `carry`
  (the mine, the toy, the emitter), `splice` (three frames, the wire strippers in her mouth), `set_down`,
  `form` (three frames and the pulled kick), `sit_plain`, `tense`, `ears_up`, `slump` and `facepaw`. The
  moves are drawn from the side, and the ones she does at a counter have a toward and an away drawing
  (`nose_nudge_down`, `nose_nudge_up`). The headband is its own sheet, `bajonka_ops_band`, with it in every
  frame except `sit_plain`; the map's `solo.sheets` swaps to it once the stash is open. What she carries is
  drawn at her mouth from `ops_carry` (`solo.carrySheet`), and what she sets down stays in the room
  (`obj_ops_mine`, `obj_squeaky_toy`, `obj_ops_emitter`, `obj_laser_line`). Her cream patch stays on her left.
- The pause menu is closed in solo: start opens a one-line window, "Management does not pause." *(new)*
- Chapter 11's infiltration can use the same mode with a watcher whose `onSeen` matters. Whether she is on
  screen there is that chapter's question for Lucky. This spec does not answer it.

### The command window in the field

`{"commandWindow": {"who": "lucky", "lock": "riff", "reason": "The contract."}}` draws Lucky's battle command
window over the map, moves the cursor to the named command, grays it over 600 ms and shows the reason line.
One use, in the stinger.

## Audio

New songs, all synthesized from `src/audio/songs/`:

| id | Use | Notes |
|---|---|---|
| `ch04_strip` | the Strip and the grounds | a bazaar in a hurry; `thin` gives up a voice indoors |
| `ch04_bajonka` | the sequence | pizzicato and a snare with the snares off; stops dead at the boot. Shannon's speaker is a quiet voice inside it: soft, acoustic, original, never named |
| `ch04_backstage` | the staging area | air conditioning with a chord in it |
| `ch04_bring_it_back` | the opening round | in four, `swing: true`, 132 BPM; the bass is Earl: the root on every swung eighth |
| `ch04_main_stage` | the Main Stage before the final | a house PA playing nothing in particular |
| `ch04_quantized` | phase 1 | 120 BPM, in four, every voice hard on the grid; the bass is Greg: the root on every quarter |
| `band_monsters_138` | phase 2 | "Monsters" re-barred in thirteen, accents 1, 4, 7, 10, 12, with the bass held (the realtime audio check fails on a silent step) |
| `ch04_lot` | Lot C, before the set | a generator and somebody else's band through one speaker |

`band_hunger` (shipped) is the lot set. The win sting is the four-chord one. New SFX recipes: `bark_wall`,
`wire_strip`, `laser_arm`, `kaboom`, `cough`, `fist_bump`, `amp_drag`, `breath_big`, `syllable_whiff`,
`buzzer` (the `zap` recipe, longer), `glass_tap`, `latch`, `snore`, `generator`, `generator_die`, `ice`.
Every recipe lasts 3 seconds or less.

A song with `swing: true` is still written on a straight grid of three steps a beat (`stepsPerBeat: 3`), so
the sequencer needs nothing new. `validateSong` checks that a swung song's bass voice has a note on the first
and third step of every beat, since the fight leans on it.

## Content inventory

### Overworld sprites (16x24 unless noted)

`scout`, `checker`, `greg`, `salamander` (on a folding chair, with `salamander_wrap`), `alibi` (shipped; new
anims `alibi_wipe`, `alibi_stand`), `ppp_man`, `earl_man` (with `earl_coil`), `session_guitar`,
`session_drums`, `tall_guitarist` (seated, 16x32; with `tg_button`, `tg_thumb`, `tg_tap`), `sponsor`,
`announcer`, `crew`, `lot_boss`, `hospitality`, `crowd_scout`, `crowd_linen`, `feral_scooter`, `hype_drone`,
`shannon_soot`, `shannon_clean`, `shannon_kick`, `pete_wag`, `pete_sleep`, `lucky_dull`, `lucky_guitar_lap`,
`lucky_case_close`, `phoenix_puddle` (with the eye frame), `diego_amp` (the gait), `bajonka_ops` (16x16, about
forty frames: the sequence, under Solo), `bajonka_fridge` (the night save point, sitting).

The poopoopeepee man is an original design and not a likeness of anyone: a big bald man with a
handlebar moustache, in a sequined coat, boxing boots, a bow tie on no shirt, and a leather jock strap worn over
his trunks *(canon, Lucky)*. Earl is his brother in a flat cap and a work shirt. The session
players wear clean button-downs and look like they are from a different game. Chapter 10 needs all three
sheets. The Tall Guitarist, the Scout and Salamander are the comic's characters, drawn as types, and none of
them carries anyone's real name.

### Objects

`obj_amp_rusted`, `obj_brisket_tank`, `obj_blimp_shadow`, `obj_road_case`, `obj_greg_rig` (two frames),
`obj_riser_cover` (the dust cover), `obj_xxx666_plate`, `obj_bracket` (and a chalk copy), `obj_kurt_table`,
`obj_honor_box`, `obj_monitor`, `obj_judges_table` (with the button and the X lamps), `obj_glass`,
`obj_generator`, `obj_flatbed`, `obj_sandwich_board`, `obj_claymore`, `obj_squeaky_toy`, `obj_laser_line`,
`obj_floorboard`, `obj_mote`, `obj_fridge_door`, `obj_crater`, `obj_guitar_case`, `obj_coupon_holo`,
`obj_clipboard_holo`, `obj_coupon_chip`, `obj_ledger`, `obj_lyric_balloon`, `obj_poncho_row`.

### Battle sprites (32x32 unless noted)

`feral_scooter_b`, `brand_ambassador_b`, `wristband_checker_b`, `hype_drone_b`, `ad_blimp_b` (64),
`the_line_b` (64), `ppp_man_b` (48; idle, announce, breath, scat, bow), `earl_man_b`, `session_guitar_b`,
`session_drums_b`, `alibi_b` (48; idle, strike, calibrate, mic), `salamander_b` (lying down), `greg_b`,
`rhythm_array_b` (48), `tall_guitarist_b` (48; sip, watch, reach, tap, thumb), `sponsor_b`,
`parking_enforcement_b`, `tow_drone_b`. Gear layers for the five new pieces.

### Words, portraits, tiles, UI

- Words: `word_squeak`, `word_kaboom`, `word_bzzzzt`, `word_shoobedoo`, `word_bip`, `word_zaz`,
  `word_skeebop`.
- Portraits: `scout`, `greg`, `alibi` (shipped), `ppp_man`, `earl_man`, `tall_guitarist`, `sponsor`,
  `shannon_soot`, `lucky_dull`, `phoenix_melting` (shipped), `phoenix_puddle`. Salamander, the session players
  and the announcer speak without one.
- Tilesets: `wasteland` (dust, neon, stalls, cable ramps, chain link, asphalt) and `backstage` (carpet tile,
  flight cases, taped cable runs, stage deck, velvet rope). `interiors` gains the scorched kitchen tiles.
- Battle backgrounds: `strip`, `grounds`, `lot`, `backstage`, `side_stage`, `main_stage`.
- UI: the lamp's pip, notch and four marks; the dodge ring; THE FINGER and the X lamps; the objective arrow
  and the glance's floor tint in solo.

### Data files

`src/data/maps/ch04_*.json` (7), `src/data/scripts/ch04_*.json` (about 9 files by scene),
`src/data/npcs/ch04_*.json`, and additions to `encounters.json` (10), `enemies.json` (18), `riffs.json` (the
word and 18 node riffs), `practice.json` (22 nodes), `equipment.json` (8), `items.json` (11), `shops.json` (2),
`tabs.json` (two tabs and one credit). `src/engine/battle/scripts/ch04.js`.

## Engine extensions required

Each is listed with the fallback if it will not hold.

| # | Extension | Where | Fallback |
|---|---|---|---|
| E4-1 | Solo mode: Bajonka as the player, her moves, objectives in order, a watcher's glance | `ExploreScene`, `MapLoader`, `Entities`, `Input`; a data test | the sequence as a cutscene with her on screen and seven `choice` prompts; no roll, no glance |
| E4-2 | Dodges: `dodge` on a move, `dodges` in an enemy action, the ring | `BattleModel`, `BattleScene`, `BattleHUD` | every hit rolls 50% on NORMAL and the grid lesson is told, not played |
| E4-3 | Swing: `swing: true` on a song, `BeatClock.judgeSwing`, the tell pip, timed riffs judged late | `BeatClock`, `Audio`, `BattleHUD` | a straight window shifted 150 ms late |
| E4-4 | Volleys: word objects in an arc, one dodge each, Sticky's knock-downs | `BattleModel`, `BattleScene` | one dodge for the whole chorus |
| E4-5 | Fixtures that move: `inch`, `chairBack`, a watcher that slides | `BattleScene` (`stage` effects) | they are gone between rounds two and three |
| E4-6 | Quantized schedules and a four-move plan on the SETLIST | `BattleModel` (`planFor(enemy, n)`), `BattleHUD` | the next one only, as Second Opinion shows |
| E4-7 | The `offgrid` dodge and the four marks | `BeatClock.judgeOffGrid`, `BattleHUD` | any accent dodges, the first included |
| E4-8 | The cycle judge on every loud action, `onCycle` | `BattleScene`, `BattleModel` | only grid riffs and timed riffs are judged |
| E4-9 | A boss with no HP and no bar of its own: a stage bar the script owns, gray damage numbers | `BattleModel`, `DamageText` | he gets a `bar` and the gag line stays |
| E4-10 | Strikes: three X lamps | `BattleModel`, `BattleHUD` | a slip beside the SETLIST: X X X |
| E4-11 | BZZZZT: cancel a telegraph, a planned step or a `reach` | `BattleModel` | it breaks locks only |
| E4-12 | State locks: `flags.embargo` closes RIFF, with the reason | `setup.js` | an encounter lock on every Chapter 5 fight |
| E4-13 | `commandWindow` in the field | `EventRunner`, `UIScene` | an `insert` of a drawn window, two frames |
| E4-14 | Dueling risers: `traits.riser` | `BattleScene`, `BattleBackground` | the riser is painted into the background |
| E4-15 | The new riff fields for tier 2 (the table under Jammies) | `BattleModel`, `Practice` | a node whose field will not hold is left a padlock, and the PR says which |
| E4-16 | `validateSong` for swung songs | `Audio` | none needed |
| E4-17 | `Chapters.js`: Chapter 5's row, and `ch05_start` as the stub | `Chapters.js`, a script | none needed |
| E4-18 | A second `card` pattern, `linoleum` | `Card.js` | `space` |

Nothing here changes the save format. The save stays `version: 2`.

## Tests

- **`tests/data.test.mjs`**: every new id resolves; the seven maps have backgrounds; no script moves or
  animates a Bajonka sprite outside a `blackout`, except `ch04_usurper`, `ch04_counter_offensive` and
  `ch04_friendly_fire` (the shipped rule, with Lucky's one exception written in by name); only `ch04_apartment`
  carries `solo`; `bajonka_ops` has every anim the objectives name, and no script gives her a line; the list
  has eight names in the brief's order, starts with Ella Fitzgerald and ends with GG Allin; no enemy id or
  name contains "potato"; `ch05_start.json` is the new seeded start.
- **`tests/battle.test.mjs`**: a dodged hit misses and an undodged one lands; `judgeSwing` (late lands, clean
  misses, WIDE, AUTO); a volley loses a syllable to Sticky and more to his accents; IMMINENT cannot be held
  under its floor; the list ends the fight at every depth, and at depth 8 Earl speaks; the third chorus makes
  Diego ask; the quantized schedule does not slip when a step is lost; `judgeOffGrid` (an accent dodges, a
  mark crits, the first accent does not count, no drummer means no dodge); the buzzer ends phase 1 at 35% and
  at round 9; every `onCycle` case moves THE FINGER by its number; the reach is withdrawn by 12 points and by
  BZZZZT; three X's lose; round 14 loses; mercy turns on; each tier 2 node; `flags.embargo` closes RIFF.
- **`tests/field.test.mjs`**: the deadline label's steps; the hospitality ration by wristband.
- **`tests/chapter4_engine.mjs`** (browser, a dev room): solo's trot, ROLL into a `low` tile, VAULT, CLIMB
  and DROP; an objective out of order clicks; a glance sits her and a ROLL passes under it; the ring; the
  lamp's pip, notch and marks; the command window in the field.
- **`tests/chapter4.mjs`**, the honest playthrough, from `tests/fixtures/ch04_start.json` to the title: every
  cutscene's canon lines in order (the comic's and the brief's, checked as strings); the sequence done in
  order; the opening round won at depth 8; both sidequests; tier 2 bought; phase 1 to the lyric; THE FINGER
  filled; the coupon; four dollars; RIFF gray; `ch4Complete`. It writes `ch04_mid.json` and, with
  `CH4_END_FIXTURE_OUT`, `ch05_start.json`.
- **`tests/chapter4_wrong.mjs`**, the twin. Sections: (A) the gate is shut before the Scout, and the
  clipboard's two gray options stay gray; (B) the sequence out of order: every later objective clicks, each
  toy tile, seen five times and never seen, a treat kicked back, the kick at Pete pulled, forty seconds idle,
  and KABOOM whatever was done; (C) backstage without the wristband; (D) the
  opening round with nothing dodged and nobody asking, to Diego's own question; (E) [That's enough] at each
  depth, and the sticker only at 7; (F) the plants: Greg's line, Phoenix's line, the plate, both board lines
  and the Fourth State line, Earl after the round, the empty stands; (G) the lot dry, then gassed; (H) TWO
  WATERS by the silver band, by the truck, and with the first water drunk; (I) phase 1 with Sticky down: no
  dodge is offered; (J) phase 1 on his beat: every hit a crit, game over, retry from the monitor; (K) THE
  FINGER played clean: zero at round 5, Greg's line, the mercy; (L) three X's; (M) round 14; (N) BZZZZT on a
  reach; (O) the Sponsor talked off, stacked, and left alone; (P) a BAJONKA call in each scripted fight; (Q)
  the stinger: one option, no cancel, RIFF gray in a fight started by the debug menu afterwards.
- `npm test -- --chapter 4` runs the fast tests, the build, and the three browser suites. Every earlier
  chapter's suites stay green.

## Build slices

Two pull requests. Each slice is a commit that ends green.

**Part one: the opening round.**

1. **Engine A.** E4-1 to E4-5, E4-15, E4-16, E4-18 and the tier 2 nodes. `chapter4_engine.mjs`.
2. **Maps and cutscenes.** The Strip, the apartment copy, the grounds, backstage and the Side Stage, with
   stand-in art. CS4-01 to CS4-11. The sequence.
3. **Battles.** The four chokepoints, the Ad Blimp, the Line and the poopoopeepee man. Simulation notes in the
   pull request.
4. **Art and music.** Everything part one shows, and the three sheets Chapter 10 needs.
5. **The proof.** `chapter4.mjs` to the midpoint save and sections A to F of the twin.

**Part two: the Main Stage.**

6. **Engine B.** E4-6 to E4-14 and E4-17.
7. **Maps and cutscenes.** The lot, the Main Stage, the night apartment. CS4-12 to CS4-19. The sidequests.
8. **Battles.** THE LOT, phase 1 and THE FINGER.
9. **Art and music.**
10. **The proof.** The whole of `chapter4.mjs`, the twin's sections G to Q, `ch05_start.json`, the roadmap and
    the bible.

## Risks and cuts

**Risks.**

1. **Three rhythm inputs in one chapter.** Swing, off the grid and the cycle are each new. Every one has
   AUTO, WIDE, a tell that can be heard and seen, and a way to win without it: Diego asks, round 9 comes,
   Greg calls the count.
2. **THE FINGER punishes what the game taught.** That is the fight. The tips say so in the first round, the
   bar moves visibly on the first action, and a clean press says "Clean." in the same place a crit says CRIT.
3. **The sequence is a comic page the player performs, and it needs about forty frames of one dog.** If it
   reads as busywork it loses FORM and the treats first, then goes to its fallback. The fallback keeps her on
   screen and loses nothing the story needs.
4. **The list says real names.** It is Lucky's exception, in `CLAUDE.md`. The data test holds the eight names
   and their order, so nothing can be added by accident.
5. **88 is a lot at level 14.** It is the Chapter 10 number and the reason to learn the dodge. The simulation
   decides whether the first strike of the fight is aimed at Phoenix, who can take it.
6. **Phoenix is MELTING through two maps.** Chapter 2 did this for one. Water is free at the gate from Greg
   and once at hospitality, and Tupperware cures it.

**Cuts, in order.** The first is cut first.

1. THE LOT. The jammy goes to the Line instead.
2. TWO WATERS, down to Greg's first water and a line.
3. The Ad Blimp, then the Line.
4. The Sponsor's TALK. He stays, and can only be beaten or stacked.
5. The toy's three tiles. The toy goes where it goes.
6. The Strip's second chokepoint. Its XP moves to the first.
7. The honor box, the crate and the lanyard.
8. The dueling risers as drawn stage: painted into the background.
9. The sequence, to its cutscene fallback.
10. The opening round as a fight. The brief says it is cut before any plant is. If it goes, CS4-09 to CS4-11
    stay as one scene: the mission statement, the Ella exchange, the buzzer, the board's line, Earl and the
    empty stands. The list becomes a `choice` in the field. PONCHO is still handed over.

**Never cut:** the signature; SQUEAK and KABOOM; Greg, his line, the bass that breathes and Phoenix's line;
the plate under the cover; all three painted lines on the board; Earl and two clean shirts who are gone
afterward; the lyric and BZZZZT; "Sorry about your divorce."; THE FINGER having no HP; the ledger; the crater
and the window; RIFF going gray; DAY 1 / 30.

## Calls made in this spec

Each is a decision the brief or the progression doc left open. Lucky can overturn any of them. The five marked
(L) are Lucky's own, under Decided by Lucky.

**Story and staging.**
1. **TWENTY-NINE DAYS LATER.** Chapter 3 ended on RENT DUE: 30 DAYS. This chapter opens with a day left of
   it. Lucky does not correct the card.
2. **The festival is on Planet Texas**, since every state is a planet. The comic's "Texas-asteroid sun" is
   the light on the Strip. Nobody says either name.
3. **The eviction tag is a label, not a clock.** It steps at six story beats. The bracket is a day long and
   a real countdown would only punish walking around.
4. **Lucky signs knowing.** One live option. [Read it] is gray because Diego already did. [Slap it] is gray
   because of tomorrow morning. The clipboard thread: slapped, signed blind, signed with eyes open.
5. **Shannon's speaker plays an original tune that is never named.** The comic names a real artist's track.
   The game cannot ship one, and her Chapter 3 heckle already says the name once.
6. **Bajonka is on screen for the sequence, and only the player sees her work.** (L) The first half is Lucky's
   answer. The second half is this spec's reading of it: nobody in the room sees her do anything. When
   Shannon looks, a dog is sitting on the linoleum. She is silent, as the brief says.
7. **Bajonka is at the festival's save points and at home.** (L) The game does not explain it.
8. **The toy's tile is the player's choice and changes nothing.** Pete stops beside it wherever it is. The
   boot finds it wherever it is.
9. **"Management does not lose. This is filed as PENDING."** The bible says she loses once. The paperwork
   does not agree yet. Chapter 11 files it.
10. **Salamander is in.** (L) He is in the comic and not in the brief or the bible. He is Alibi's other
    bassist, he has no lines, and he fights lying down.
11. **Greg's bass breathes by one pixel** and no text in the game refers to it, the scan line included.
12. **Alibi's stage rig is the Rhythm Array.** The comic calls it a massive analog drum machine rig. The
    XXX-666 stays under its cover all chapter, as the brief plants it.
13. **The Tall Guitarist judges the Side Stage too**, from a folding table, so his chair can slide back as
    the brief wants. His introduction is still the Main Stage.
14. **The final is head to head on two risers.** (L) The comic has Alibi play alone and get buzzed. The brief
    makes it a fight. Here both bands are on stage, the buzzer ends his set, and the band plays the second
    half to the table alone.
15. **The lyric is black bars.** (L) Three words can be read. What it says is the narrator's one line.
16. **The session players get one line each and Earl gets "Yep."** before the fight. Earl's line in the fight
    is the brief's.
17. **A coupon processing fee** takes the band fund to $4. Every chapter ends broke.
18. **The stinger draws the command window in the room** and grays RIFF there, so the player sees the
    mechanic taken and not a caption about it.
19. **The apartment is a copy**, so the shipped map and three chapters of tests are not touched.
20. **No van interior, no lanes and no parking.** The card has the van cross it. VALET was the last parking.
21. **THE ROOT CANALS** is the band on the board that carries this chapter's Dale Nixon credit.
22. **The lot holds its last slot.** "LAST SLOT: HELD. EVERY YEAR." It is for THE FOURTH STATE and nothing
    says so until Chapter 11.
23. **Kurt's crate has a gap** the width of one record, if the band holds the Mystery 7-inch. One line.

**Systems.**
24. **Dodging is a press, and it is new.** The brief says timing becomes dodging. This is the first time the
    player presses on the enemy's turn.
25. **The swing window** is the TIMING window moved to two thirds of the beat, and a clean press is told it
    was clean.
26. **Hits slow IMMINENT and cannot stop it.** Three points a hit, twelve a round at most.
27. **After the third chorus Diego asks by himself**, so the fight cannot be stuck.
28. **A name strikes a turn off his SETLIST.** That is how "every name costs him a turn" is shown. The depth
    is also two crowd a name.
29. **Earl and the session players are fixtures.** Nobody hits them and BAJONKA's cursor does not reach them.
    What makes the players leave is never the band.
30. **Phase 1 ends on the buzzer**, at 35% of Alibi's HP or the end of round 9. He is not knocked out. He is
    disqualified by his own lyric.
31. **Greg cannot be hit or served.**
32. **Off the grid.** The dodge is an accent that is not on a quarter. The downbeat does not count, because
    that is the one place the two agree.
33. **THE FINGER's numbers**, and what clean means: a press on a quarter in four. OUT OF TUNE is good. TUNE
    costs. An off press is nothing.
34. **Three X's, or fourteen rounds.** Those are the ways to lose to a man who is not attacking.
35. **BZZZZT buzzes the buzzer.** PROGRESSION says it cancels a telegraphed move. His reach is one.
36. **The Sponsor can be talked off the table.** He had a band. They had a logo.
37. **Mercy is Greg**, from the wings.
38. **The songs.** "Monsters" in thirteen at the table and "Hunger" on the flatbed. Neither title is said.
39. **XP.** 520 on the critical path against PROGRESSION's 555, split 60, 70, 110, 150 and 130, so that the
    levels land at the backstage door, after Alibi and at the thumb. A full clear ends at 16, not 18.
40. **Phoenix is MELTING outdoors.** The comic has them evaporating. Chapter 2 built the status.
41. **The second water** comes from a silver wristband the session players left behind, or from the truck.
42. **THE LOT's clock is FUEL**, eight rounds, and running dry is not a game over. Riffs are free there.
43. **All 22 tier 2 nodes are written in this chapter**, because the tier opens here.
44. **The sticker ONE OF THE GREATS** lets its wearer land late for good.
45. **The per diem.** $25 for the opening round, so a full clear affords one instrument.
46. **New names:** the Strip, Lot C, Quantum Brisket (the comic's), Artisanal Hydration, the Rhythm Array, THE
    ROOT CANALS, the Demo Model, the Endorsement Bass, the Brisket Smoker Cab, the Festival Lanyard, LOT C,
    the Feral Scooter (the comic's), the Brand Ambassador, the Wristband Checker, the Hype Drone, the Ad
    Blimp, the Line, Parking Enforcement, the Tow Drone, THE SPONSOR, the statuses UNPLUGGED, ON HIS BACK,
    CALIBRATED, WRONG COLOR and DEAF. No name added here is a real person's.

## Decided by Lucky

Five things in this chapter were Lucky's to decide. These are the decisions, and the spec is written to them.

1. **Playable Bajonka.** "This is the exception to the rule. Bajonka is visible, fully playable, and her
   commando/martial arts background is on full display." The sequence is on screen from the cabinets to the
   paw down her face (CS4-03 to CS4-05, and Solo under UI and presentation). The rule "Nobody sees Bajonka do
   anything" holds everywhere else, in this chapter too.
2. **Bajonka at the festival's save points while she is at home.** "She's at both, unexplained."
3. **Salamander.** In. Silent, as the comic has him.
4. **The final as a head to head.** The default: two risers, both bands on stage, the buzzer ends his half.
5. **The lyric.** Black bars with three readable words.

## Defaults used

- The bible's sidequest open question 3: sidequests are flyers and the log is TABS. THE LOT is a tab on the
  bracket board, and TWO WATERS is a ration tab from Greg.
- `docs/PROGRESSION.md`'s proposals are used as written for the tier 2 nodes, the word BZZZZT, Bajonka's
  fixed verbs and the DISQUALIFIED: EXCESSIVE TONNAGE sticker.
- The brief's proposals are used as written for the opening round's mechanics, the order of the middle of the
  list, the rewards, and the placement of this chapter's Dale Nixon credit on the bracket board.
- The bible's open question 11 (what the beam and Branch B do to the BAJONKA command) is not touched. No
  other open question in the bible touches this chapter.

## Bible and roadmap changes the build makes

The build's two pull requests carry these, so the bible does not lag the game. This pull request changes no
story.

- **Roadmap.** Chapter 4's status, one half at a time. Chapter 3's status row, which still says part two is
  next. New systems rows: a defensive press (dodges), off the grid, and solo mode. The ledger rows
  under What Chapter 5 reads.
- **Bible.** Characters: a row for Salamander, and the Scout and the Tall Guitarist if Lucky
  wants them in the table. Voice rules: the exception beside "Nobody sees Bajonka do anything", in
  Lucky's words, with what it covers (this sequence) and what it does not (everything else). Running gags,
  "Bajonka handled it": PENDING.
- **`docs/chapters/CH04_BRIEF.md`.** The final's staging, Bajonka on screen, the fee, and Lucky's five answers.
- **`docs/PROGRESSION.md`.** Chapter 4's XP row and full-clear level, and the sticker ONE OF THE GREATS.
- **`CLAUDE.md`.** One sentence under "Bajonka never speaks as a dog and is never explained": she is seen at
  work once, in Chapter 4, and she still does not speak.

## What Chapter 5 reads

Rows for the roadmap's carry-over ledger, added when the chapter is built.

| State | Written | Read |
|---|---|---|
| `flags.embargo`; RIFF closed, "The contract."; `vars.deadlineLabel` EMBARGO, `vars.deadlineValue` DAY 1 / 30 | CS4-19 | Ch 5: the whole chapter; the lift at 00:00:01 |
| Embargo Terms (key item) | CS4-02 | Ch 5: the grievance; Ch 7: a clause, if PAST DUE takes it |
| `flags.evictionCancelled` | CS4-18 | Ch 5: the apartment as a workplace; Ch 6: the collision takes it |
| `flags.ch04_kaboom`; the crater | CS4-05 | Ch 5: the cat comes in by it; the Cold War |
| Pete, unharmed; PENDING | CS4-05 | Ch 5: the dossier; Ch 11: filed |
| `flags.metGreg`; Greg's bass | CS4-08 | Ch 12: the rascal |
| `flags.ch04_sawRig`; the XXX-666 under its cover | the riser | Ch 5: QTY 13, SHIPPED 12; Ch 10; Ch 11 |
| `vars.ch04_listDepth` (0 to 8) | the opening round | Ch 10: "You asked." / "All eight." |
| The poopoopeepee man's first band, gone; Earl | CS4-11 | Ch 10: the gift-shop register; same Earl, new band |
| PONCHO (WEAR) | CS4-11 | any; never needed |
| The board: EXCESSIVE TONNAGE, SANITATION, DETONATION | `ch04_board` | Ch 6: Kurt; Ch 11: Sledge, under the same board |
| The word BZZZZT | CS4-14 | every chapter |
| Playing late | the opening round | Ch 10: Alibi plays late on purpose |
| `flags.alibiBuzzed`, `flags.ch04_ledgerSeen`; `vars.alibiNotes` read | CS4-14, CS4-16 | Ch 5: the dozen arrive; Ch 10: "I recalibrated." |
| `vars.crowdBank` (212 to 299 after this chapter) | both rounds; the lot | Ch 12 |
| `flags.ch04_watersDone` | TWO WATERS | Ch 12: he has two |
| `credit_ch04` (key item, optional) | the bracket board | LINER NOTES; Ch 12 |
| `flags.ch04_lotDone`, the LOT C sticker | THE LOT | Ch 11: the same lot, if the band comes back |
| The stickers ONE OF THE GREATS and DISQUALIFIED: EXCESSIVE TONNAGE (optional) | CS4-11; the honor box | every chapter |
| `flags.ch04_sponsorTalked`, `vars.ch04_toyTile`, `vars.ch04_xCount` | along the way | optional lines later |
| Tier 2 nodes owned | PRACTICE | every chapter |
| What the merch row sold | the grounds | every chapter until the collision takes what is not worn |
| `flags.ch04_tinkered` | a save point | TINKER comes back once a chapter |
| The Bracket Wristband (key item) | CS4-02 | nothing yet |
