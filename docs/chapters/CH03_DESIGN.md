# Chapter 3 Design: The Merch Table Incident / Eat the Rich (Literally)

The build document for Chapter 3. It is written from `docs/chapters/CH03_BRIEF.md`, the bible, the comics
(`docs/comic-outlines/Issue 2 Outline.txt` and `docs/comic-outlines/Issue 3 Page Outline.txt`) and
`docs/PROGRESSION.md`, in the shape of `docs/DESIGN.md` and `docs/chapters/CH02_DESIGN.md`. Where this document
and `docs/ARCHITECTURE.md` disagree, ARCHITECTURE wins on how it is wired and this document wins on what the
chapter is. Everything the chapter needs that the engine does not have is listed once, under **Engine extensions
required**, with a fallback.

Target: 90 to 110 minutes from CONTINUE on an end-of-Chapter-2 save to the armchair. Estimated 99 minutes on the
critical path and about 125 with everything optional. The roadmap says 2 hours. The chapter is two comic issues,
two locations and two bosses, so it is built in two halves that split at the Library dock. Each half is its own
pull request, and part one ends on a save point.

Lines in quotes are verbatim from the comics unless tagged *(new)*. Lines tagged *(new, brief)* are the brief's
own new lines. Everything tagged *(new)* can be improved. A comic line that ends in a dash is written here
without the dash, and the step says what cuts it off.

## Pillars

1. **Every room has a rule about noise, and the band is on the wrong side of all four.** The Library wants
   quiet. Alibi wants clean. The potatoes want to be listened to. The dome is rated for four-four. Each rule is
   one system: the SHHH meter, the set that goes badly, TALK, the 13-step grid.
2. **The first fight you cannot hit your way through.** The Great Tuber gets bigger when it is hit. Diego is the
   only one in the band who would think to ask it how it is doing.
3. **Lucky signs for Phoenix.** The eviction clock is real and nothing the player does stops it. On the
   clipboard the only live option is the one Lucky would never pick for themself.
4. **The drum slot empties, and it is filled wrong.** Warner leaves on time. Sticky cannot play in four. The
   defect is the plan, and the boss is built so that only the defect works.
5. **Lucky's color is still the HUD.** Reverent pink, magenta, pale pink, bruised purple, a protective glow, a
   collar that holds all of it in, and then the collar comes off.
6. **Rent gets paid and it is still a countdown.** The chapter ends with a briefcase emptied on screen, four
   dollars, and a new clock.

## Scene-by-scene flow

Cutscene ids (CS3-nn) are script ids under `src/data/scripts/ch03_*.json`. Battle ids are keys in
`src/data/encounters.json` and, for scripted fights, `src/engine/battle/scripts/ch03.js`. Minutes are for a
first-time reader.

**Part one: the Library.**

| # | Scene | Toon | Map / scene | Cutscenes and battles | min |
|---|---|---|---|---|---|
| 1 | The next night | 1 | `ch03_van` | CS3-01 `ch03_start` (THE NEXT NIGHT; thirteen potatoes and a Sharpie; the tarp ticks) | 2 |
| 2 | The dock | 1 | `ch03_dock` | CS3-02 `ch03_title` (the title card; "Pick one."; the sign) | 1 |
| 3 | Old paper | 1 | `ch03_library` | CS3-03 `ch03_old_paper` (the room; the stamp; bring your own table) | 3 |
| 4 | The stacks | 1 | `ch03_stacks`, `ch03_annex` | CS3-04 `ch03_quiet` (the SHHH meter); **`ch03_quiet_please`**; three on-map fights (the first teaches BAJONKA); CS3-05 `ch03_things` (the table). Optional: OVERDUE, the Card Catalog, the local-music shelf | 13 |
| 5 | Rat Fight | 1 | `ch03_ya`, `ch03_library` | CS3-06 `ch03_set_table` (the stool, the cash box); CS3-07 `ch03_rat_fight` ("SHHHHHHHHH!" / "Woo.") | 3 |
| 6 | Alibi | 0 to 1 | `ch03_library` | CS3-08 `ch03_alibi` (THUD; reverent pink); CS3-09 `ch03_the_foil` (math and pressure; magenta) | 3 |
| 7 | The merch table | 1 to 2 | `ch03_ya` | CS3-10 `ch03_merch` (EVICTION IMMINENT; the clock goes live); CS3-11 `ch03_first_whisper` (TALK; on in five) | 4 |
| 8 | The double shift | 2 | `ch03_library` | CS3-12 `ch03_double_shift`; **`ch03_tantrum`** (THE SET; every input degrades) | 5 |
| 9 | The verdict | 1 | `ch03_library` | CS3-13 `ch03_verdict` (he shakes his head; pale pink; "...thanks.") | 1 |
| 10 | **Mid-boss** | 2 | `ch03_ya` | CS3-14 `ch03_argument`; **`ch03_great_tuber`** (Diego, alone) | 7 |
| 11 | The incident | 2 to 1 | `ch03_ya` | CS3-15 `ch03_whack` (the boot; the put-down; bruised purple); CS3-16 `ch03_rock_bottom` (FINALIZED; the number; unhoused) | 3 |
| 12 | Pack it up | 1 | `ch03_ya`, `ch03_library` | free roam as three: twelve potatoes on the floor and one under the sci-fi shelves; Alibi's set. Optional: the Heirloom Tomato | 3 |
| 13 | The briefcase | 1 | `ch03_library` | CS3-17 `ch03_stage_edge` (the cardboard box); CS3-18 `ch03_briefcase` ([Sign it]) | 4 |
| 14 | The dock | 1 to 2 | `ch03_dock`, `ch03_van` | CS3-19 `ch03_warner_leaves`; CS3-20 `ch03_little_guy` (the seed cart; the cup holder; the second card; save) | 3 |

**Part two: the mansion.**

| # | Scene | Toon | Map / scene | Cutscenes and battles | min |
|---|---|---|---|---|---|
| 15 | Yachts | 1 | `ch03_approach`, `ch03_van` | CS3-21 `ch03_yachts` (vital organs; auto-dock) | 1 |
| 16 | Turtleneck hell | 2 | `ch03_van` | CS3-22 `ch03_turtlenecks`; CS3-23 `ch03_secret_weapon` (SCHLUCK; 13/8; **Sticky joins**) | 4 |
| 17 | The service corridor | 1 | `ch03_service` | CS3-24 `ch03_oil`; **`ch03_spill`** (the grid; the sting falls down the stairs); two on-map fights; CS3-25 `ch03_back_door`. Optional: the Ice Sculpture, the Thought Leader, the staff board | 10 |
| 18 | The gala | 0 | `ch03_gala` | CS3-26 `ch03_keynote` ("disruptive"; the haunted house; she is gone; so is Diego) | 4 |
| 19 | Networking | 1 | `NetworkingScene` | CS3-27 `ch03_investor` (the pitch; THE TRUNK FUND). Optional: SMALL PLATES, **`ch03_small_plates`** | 3 (+4) |
| 20 | The green room | 1 to 2 | `ch03_hall` | CS3-28 `ch03_synergy_triad` (SWOOSH! R-R-R-RIP! THUD.); CS3-29 `ch03_crime_scene` (cordwood; thumbs) | 3 |
| 21 | Load-in | 1 | `ch03_hall`, `ch03_dining_hall` | CS3-30 `ch03_loadin` (oil on the white floor); save | 2 |
| 22 | The main course | 1 to 2 | `ch03_dining_hall` | CS3-31 `ch03_main_course` (Jeff; the truffle); CS3-32 `ch03_inner_truth` (the curtains; the critique; SPLATTER) | 3 |
| 23 | **Boss** | 2 to 3 | `ch03_dining_hall` | **`ch03_dinner_service`** (THE REINFORCED DOME; SHIELD against DONENESS) | 9 |
| 24 | Vacuum | 3 | `ch03_dining_hall` | CS3-33 `ch03_vacuum` (the van door; the yacht; the mop) | 2 |
| 25 | Rent | 1 to 0 | `ch03_van`, `apartment` | CS3-34 `ch03_rent` (PAID; 30 DAYS; four dollars); CS3-35 `ch03_stinger` (the armchair; Pete; save; title) | 3 |

Totals: 55 minutes for part one and 44 for part two. 15 encounters: 5 scripted on the critical path, 5 on-map
fights that sit in chokepoints (three in the stacks, two in the service corridor), 4 optional on-map fights
and 1 optional fight that can only be won on TALK. Party level on the critical path: 10 at the dock, 11 in the
stacks, 12 after the Great Tuber, 13 at the stinger.

**Flag spine.** Gating lives only in entity and exit conditions, so `__slime.warp` and `setFlag` can jump a test
to any scene.

```
TITLE -CONTINUE (flags.ch2Complete)-> ch03_start: state.chapter = 3, ch3Started, vars.ch03SaveBase
ch03_van   side door -> ch03_dock: ch03_title (the card) -> ch03_library: ch03_old_paper -> ch03_needTable
ch03_stacks  ch03_quiet -> ch03_quiet_please -> shhTaught ; three chokepoints (bajonkaTaught) -> ch03_annex
ch03_annex   ch03_things -> ch03_hasTable (+folding_table) ; the staff door opens (ch03_staffDoor)
ch03_ya    tape rectangle [Set it up] -> ch03_tableSet (Warner goes on) -> ch03_library: ch03_rat_fight
  -> ch03_alibi -> alibiIn -> interact Alibi: ch03_the_foil -> metAlibi (Lucky magenta)
ch03_ya    ch03_merch -> clockLive (vars.deadlineLeft; Phoenix DRAGGING) -> ch03_first_whisper -> talkUnlocked
ch03_library  stage steps [Start the set] (checkpoint) -> ch03_tantrum -> ch03_setPlayed (vars.crowdBank += 20..40)
  -> ch03_verdict (Lucky pale pink) -> ch03_ya: ch03_argument (checkpoint) -> ch03_great_tuber -> tuberDone
  (+word whack) -> ch03_whack (Lucky bruised) -> ch03_rock_bottom -> evictionFinalized
ch03_ya    thirteen potatoes (vars.ch03_potatoes; littleGuyFound) -> stage edge [Sit down]: ch03_stage_edge
  -> ch03_briefcase -> ch03_signedBlind (+contractor_waiver, +the_briefcase; Lucky glow; DRAGGING off)
ch03_dock  ch03_warner_leaves -> warnerLeft (-warner) ; van door [Get in] (checkpoint): ch03_little_guy
  -> ch03_sackGiven (-raw_cosmic_potatoes), littleGuy (+little_guy) -> the second card -save-> ch03_midpoint
ch03_van   ch03_yachts -> ch03_turtlenecks -> ch03_disguised (black_turtleneck worn by three)
  -> ch03_secret_weapon -> stickyJoined (+sticky, four jammies) -> ch03_service
ch03_service  ch03_oil -> ch03_spill -> gridTaught, sting138Once ; two chokepoints -> ch03_back_door
  -> backDoorFound (Sticky and the amp wait) -> ch03_gala
ch03_gala  ch03_keynote -> keynoteSeen (Diego gone) -> hors d'oeuvres table: ch03_investor (NetworkingScene)
  -> networked (+trunk_fund_card) -> ch03_hall: ch03_synergy_triad -> denimDown -> ch03_crime_scene
  -> backDoorOpen -> ch03_loadin -> ch03_loadedIn (four again)
ch03_dining_hall  backstage [Take the stage] (checkpoint) -> ch03_main_course -> ch03_inner_truth
  -> splatter, turtleneck torn -> ch03_dinner_service -> domeDown -> ch03_vacuum -> shannonRescued
  -> ch03_rent -> rentPaid (-the_briefcase; money falls to 4; RENT DUE: 30 DAYS) -> ch03_stinger
  -> ch3Complete -save-> ch04_start
Side flags (never gate the spine): cleared_<enemyId>, trig_<map>_<id>, vars.ch03_shushes, vars.alibiNotes,
ch03_overdueTaken, ch03_overdueDone, ch03_overdueCaught, ch03_linerNotes, ch03_tuberFlawless, ch03_thickSeen,
ch03_tomatoTalked, ch03_smallPlatesTaken, ch03_smallPlatesDone, vars.ch03_roi, ch03_tinkered, ch03_mopSeen,
bajonkaTaught, bajonkaUsed, bajonkaPageDue, bajonkaPageSeen, vars.bajonkaPages, vars.bajonkaLog.
Retry and resume flags (read only by the onEnter hooks): ch03_tuberStarted, ch03_secondHalf, ch03_domeStarted.
```

Until part two is merged, `ch03_little_guy` ends on the second card, the save and TO BE CONTINUED, the way
`ch03_start` is a stub today. It does not set `ch3Complete`. A save made there stands in the van with
`ch03_midpoint` set, and part two's `ch03_van_enter` picks it up (Shop and save scripts, Resuming).

## Maps

All maps use the ARCHITECTURE section 4 format. Coordinates are left to the build, which fixes them, and the
playthrough test reads them from the data. "Save" is a `type: "save"` Bajonka entity, and she is always already
sitting there when the band arrives.

| id | Name | W x H | Tileset | Music | Exits | Save |
|---|---|---|---|---|---|---|
| `ch03_van` | The van, inside | 16x14 | `space` | per scene | side door -> `ch03_dock`, later `ch03_service` | asleep on the snare case; at the mansion, on an amp in a turtleneck |
| `ch03_dock` | The Library dock | 24x14 | `library` | `ch03_dock` | the van; the doors -> `ch03_library` | in the van's side door, after the briefcase |
| `ch03_library` | Public Archives & Noise Shows | 36x28 | `library` | `ch03_library`, then per scene | S -> dock; W -> stacks; E -> Young Adult; staff door -> annex | on the returns cart; later at the stage edge |
| `ch03_stacks` | The stacks | 40x26 | `library` | `ch03_stacks` | E -> library; N -> annex | no |
| `ch03_annex` | The Library of Things | 20x14 | `library` | `ch03_stacks` | S -> stacks; staff door -> library | no |
| `ch03_ya` | Young Adult and Sci-Fi/Fantasy | 20x14 | `library` | per scene | W -> library | on the stool, paws on the cash box |
| `ch03_approach` | Past the yachts | 40x14 | `mansion` | `ch03_yachts` | cutscene only | no |
| `ch03_service` | The service corridor | 30x20 | `mansion` | `ch03_service` | S -> the van; N staff door -> gala | in the van |
| `ch03_gala` | The gala floor | 32x22 | `mansion` | `ch03_keynote` | S -> service; W -> hall; N dome door (closed) | no |
| `ch03_hall` | The corridor and the green room | 24x14 | `mansion` | `ch03_keynote`, low | E -> gala; back door -> service; stage door -> dining hall | in the green room doorway |
| `ch03_dining_hall` | The dining hall, under the dome | 30x20 | `mansion` | none, then the set | backstage -> hall | no (checkpoint at the curtain) |
| `apartment` | Phoenix's apartment (reused) | 16x14 | `interiors` | `unpaid_bills` | cutscene only in this chapter | the end-of-chapter save |
| (scene) | Networking | n/a | drawn | `ch03_keynote` | -> `ch03_gala` | no |

Thirteen including the scene and the reused apartment. Every map lists `"encounters": { "rate": 0, "pool": [] }`:
on-map enemies only. The four Library maps carry `"noise": { "word": "SHHHHHHHHH" }` (see Battle additions).
Every map names a `battleBackground`: `space` for the van, `library` for the dock and the hall, `stacks` for
the stacks and the annex, `young_adult`, `space` for the approach, `mansion_service`, `gala` for the gala and
its corridor, `dining_hall`, and the apartment keeps `apartment`.

### `ch03_van` 16x14
The Chapter 2 interior, copied to a new map so that `ch02_van`, its stinger and its tests are not touched. One
thing is new from the first frame: a tarp in the back, over something the size of a water heater. It is in every
van scene until scene 16.
**Interactables.** The tarp: "A tarp. Lucky's knot. Under it, something is ticking. Not like a clock. A clock
would be easier to be near." *(new)* The cup holder, before the dock: "A cup holder. Empty. The merch went
inside with the rest." *(new)* After the dock it holds Little Guy: "He is buckled in. Diego used the lap belt."
*(new)* The sack, before the table is set: "A burlap sack. VANGUARD PROPERTY. Thirteen of them have been signed
by the band. The band did not ask." *(new)* The Sharpie on the floor: "PERMANENT. It says so twice." *(new)*
Warner's stick bag, until he leaves: "A stick bag with a syllabus in it." *(new)* After: "A space on the floor
the size of a stick bag." *(new)* The tablet: "Cracked. It is showing the bill for tonight. Three bands. The
last one is one name." *(new)*
**States.** Docked at the Library (scenes 1 to 14), in transit (cutscenes), docked at the mansion (scenes 16
on, in disguise), the ride home (scene 25). **Spawn** by the side door.

### `ch03_dock` 24x14
A rusted asteroid dock under a neon sign. The van's berth at the west end. The heavy wooden doors at the north.
The book return, a slot in the wall with a brass flap. Beside it, a wire cart: the seed library. A bench and a
timetable at the east end: the shuttle stop.
**Interactables.** The sign: "PUBLIC ARCHIVES & NOISE SHOWS. Under it, smaller, in a different neon: (QUIETLY)."
The second line is *(new)*. The book return: "RETURNS. NO REFUNDS." *(new)* The seed cart: "SEED LIBRARY. TAKE
ONE. LEAVE ONE. The envelopes are stamped. Every one of them is stamped." *(new)* The timetable: "PLANET
MINNESOTA (DULUTH). ON TIME. It has never said anything else." *(new)* A punk on the bench with a paperback:
"Three bands and one librarian. She has never lost." *(new)* A Vanguard dropout by the doors: "I defected for
the interlibrary loan." *(new)*
**Triggers.** `onFirstEnter` -> CS3-02. After `ch03_signedBlind`, entering runs CS3-19. The van door after
CS3-19: "Get in? [Get in] / [Not yet]". [Get in] leaves a checkpoint and runs CS3-20.

### `ch03_library` 36x28
One big room. Towering shelves have been shoved against the walls to make a pit. The circulation desk is at the
south, and the lobby is a small room of its own under the hall, between its doors and the street doors. The reading pit fills the middle: a sunken floor with reading corners around its rim and
a stage at the north end, with a drum riser and two floor monitors. The community board is by the doors. The
local-music shelf is on the west wall next to the arch to the stacks. The door to Young Adult is on the east
wall. The green room door is north-east: "GREEN ROOM. HEADLINER." A staff door on the north-west wall is locked
from this side until the annex opens it.
**The Librarian.** An older woman, cat-eye glasses, a tight bun, a studded leather jacket over a cardigan. She
sits at the desk and stamps. During a set she stands on the desk. She has one word and it is not said to her
face: interact gives a stamped slip, never a line (see CS3-03).
**The crowd.** Eight punks, aliens and Vanguard dropouts in the reading corners, each with a book and one line.
Samples, all *(new)*: "I'm here for the noise. I'm staying for the periodicals." / "You can mosh. You cannot
dog-ear." / "Last month a guy stage dove into Reference. He's still in there. They're processing him." / "She
shushed a smoke alarm once. It stopped."
**Interactables.** The community board: flyers. One has tabs (OVERDUE, below). The rest do not: "DRUMMER WANTED.
The tabs are all still on it. Somebody drew a frowning face." *(new)* / "TONIGHT: RAT FIGHT. SLIME MONSTERS
FROM OUTER SPACE. STEVEN ALIBI. Somebody has underlined the last one twice." *(new)* The monitors: "Floor
monitors. Vintage. Someone has labeled them VINTAGE." *(new)* The local-music shelf: LINER NOTES, below. The
returns cart is the first save point.
**The cracked board.** From CS3-08 on, one floorboard by the doors is cracked. It creaks: stepping on it lights
a letter. It creaks for the rest of the chapter. Chapter 11 can still find it.
**Triggers.** `onFirstEnter` -> CS3-03. Entering with `ch03_tableSet` -> CS3-07, then CS3-08. The stage steps,
after CS3-11: "Start the set? [Start the set] / [Not yet]". The stage edge, after CS3-16 with the potatoes
packed: "[Sit down] / [Not yet]".
**Gates.** The stacks and the staff door are closed from CS3-07 to CS3-16: Lucky: "After the set." *(new)*
While Alibi plays (scenes 12 and 13) the room's meter sits at nine lit letters and the tenth never lights.
Nobody explains why she lets him.

### `ch03_stacks` 40x26
The dungeon. Corridors of shelves by call number, 000 at the east arch to 900 at the north door, with rolling
ladders, study carrels and a rare books cage. The SHHH meter is live here on the field and in every fight.
Creaky boards sit across each chokepoint, with a longer quiet way around through the carrels.
**On-map enemies.** `ch03_quiet_please` is a trigger inside the arch. Three groups hold chokepoints: three
Silverfish in the 200s (`ch03_silverfish`), two Late Fees patrolling the 300s (`ch03_late_fees`), a Squeaky
Cart with two Silverfish in the 700s (`ch03_cart_and_fish`). The cart squeaks on the map too: inside three
tiles of it a letter lights every second, so the player times the approach. The fight opens with whatever the
cart lit. Optional: the Card
Catalog in a dead end off the 000s (`ch03_card_catalog`), and the Heirloom Tomato in the seed alcove off the
600s (`ch03_tomato`).
**Interactables.** All *(new)*. A carrel: "A student, asleep on a textbook about staying awake." The rare books
cage: "RARE BOOKS. They are not rare. They are in a cage." A ladder: "It rolls. It would love to roll. Not
tonight." The 100s: "Philosophy. Somebody has shelved a cookbook here on purpose." The 300s, at 332.024:
"Personal finance. There is a gap exactly one book wide." The 700s: "Music. The punk section is one shelf. It
is the most stolen shelf in the building." The seed alcove: "SEEDS. Envelopes in drawers. One drawer is
breathing." The drinking fountain, at the west end of the 200s where the way turns up to the 300s: "A drinking
fountain. It still works. It is the quietest thing in the building." The screen fades and the band is whole
again: "The band drinks. Nobody slurps. HP and AMP restored." It works every time, like the van in the trench.
It is the only heal in the stacks. Without it the four fights back to back cost a careful band most of its HP.
**Spawn** inside the east arch.

### `ch03_annex` 20x14
The Library of Things. Folding tables stacked to the ceiling. A wall of things that can be borrowed: a ladder,
a telescope, a cake pan shaped like Planet Wisconsin, a bass on a hook, a guitar in a case with a call number.
A desk with a bell nobody rings. PAGE, a library page, sits behind it and whispers. Whispered lines are written
in parentheses and drawn in small type.
**Interactables.** All *(new)*. The bell: "A bell. There is a note taped to it. The note says no." The cake
pan: "Planet Wisconsin. The pan is accurate. It is due back Tuesday." The telescope: "It is pointed at the
dock. Somebody likes to know who is coming."
**Triggers.** PAGE runs CS3-05 the first time and `shop ch03_things` after. The staff door opens from this side
(`set flags.ch03_staffDoor`) and is a shortcut to the lobby from then on.

### `ch03_ya` 20x14
Two aisles. Young Adult Fiction on the west, Sci-Fi/Fantasy on the east. A rectangle of masking tape on the
floor in Young Adult: "MERCH. BRING YOUR OWN TABLE." *(new)* A beanbag: "A beanbag. It has consumed at least
one teenager." *(new)* A paperback on the display: "A vampire paperback. It has been dripped on. It was like
that already. No. It was not." *(new)* The sci-fi shelves stand on short legs, and there is a dark gap under
them.
**States.** Empty tape (scenes 3 and 4). The table, the pile, the stool and the cash box (scenes 5 to 10).
After the WHACK: the table on its side, the cash box on the floor, twelve potatoes scattered over both aisles
and one glow under the sci-fi shelves. If the Great Tuber was never hit, a sticker lies among them: "A sticker.
It was not here before the merch had a word with itself. WE ARE ALL SLIME." *(new)* A wet floor sign stands
in Sci-Fi/Fantasy from scene 7 on: "CAUTION. It is new." *(new)*
**Triggers.** The tape, with the table: CS3-06. Entering after `metAlibi`: CS3-10. Each potato is an object:
interact picks it up and counts it (`vars.ch03_potatoes`). The gap under the shelves: CS3-16b, below.

### `ch03_approach` 40x14, cutscene strip
Stars. Laserstein's mansion fills the right half: not a castle, a gigantic minimalist gadget, white curves and
seamless glass, with luxury yachts docked along it like teeth. The van crosses left to right, put-putting.

### `ch03_service` 30x20
The mansion's back of house. White, with one gray stripe at shoulder height that says SERVICE every four tiles.
The service airlock and the van's berth at the south. A staff board. A recycling room. A cold pantry. A wine
wall. A smart glass partition across the corridor. At the north-east, the green room's back door, sealed:
"ACCESS FROM INSIDE ONLY." At the north, the staff door to the gala.
**On-map enemies.** `ch03_spill` is scripted (CS3-24). Two groups hold chokepoints: a Sommelier Drone and two
Floor Units at the wine wall (`ch03_pairing`), and the Smart Pane with a Floor Unit at the partition
(`ch03_pane`). Optional: the Ice Sculpture in the cold pantry (`ch03_ice`) and the Thought Leader in the
recycling room (`ch03_thought_leader`).
**Interactables.** All *(new)*. The stripe: "SERVICE. SERVICE. SERVICE. In case the staff forget what they
are." The recycling room door: "Someone inside is rehearsing. He keeps starting over at 'Imagine.'" The wine
wall: "Bottles. Each one has a QR code and a mission statement." The staff board: duty slips. One has tabs
(SMALL PLATES, below). The others do not: "DOME POLISH: DONE. SECURITY: TWO (2) UNITS, MOP CLASS." / "ENTERTAINMENT:
THE SYNERGY TRIAD. LOAD-IN: THEY ARE ALREADY HERE. THEY ARE ALWAYS ALREADY HERE."
**Spawn** at the airlock. Diego wheels his amp on a hand truck (a gait override). It drips.

### `ch03_gala` 32x22
Blinding white, glass, and nothing else. A small circular stage in the middle. The hors d'oeuvres table on the
east side, with appetizers that float. A bar that pours one thing, and it glows green. The dome door at the
north, closed: "DINING HALL. SEATING AT THE CHEF'S PLEASURE." A dog with a coat like a mop sits by the wall beside it. It is
wearing a security vest and a lanyard. Toon 0: the palette is white, gray, black and one green.
**The guests.** Ten tech-bros and aristocrats in black turtlenecks, each with a green drink and one line. They
all look like they are hosting a keynote. Samples, all *(new)*: "I don't eat. I iterate." / "We're pre-revenue
and post-shame." / "I own the air rights to this conversation." / "My therapist is a dashboard." / "I have
three passports and none of them are mine."
**Interactables.** All *(new)*. The bar: one Green Drink, once: "It tastes like a notification." The stage,
after the keynote: "The headset is still warm." The dog: "A dog in a vest. It has a lanyard. The lanyard says
SECURITY. The dog does not blink. Dogs blink." The hors d'oeuvres table: CS3-27, and Tray 6 if the tab was taken.
**No fights here.** A fight on the gala floor would blow the cover, so there are no enemies on this map. SMALL
PLATES is the exception because nobody raises their voice in it.

### `ch03_hall` 24x14
A sterile white corridor off the gala, and at its east end a sliding door marked GREEN ROOM, and under that,
THE SYNERGY TRIAD.
Inside, after CS3-28: spilled sparkling water, three knocked-over acoustic guitars, and in the corner three
mustached men stacked like cordwood in their own denim (one 32x24 object). A back-door access panel. A stage
door.
**Interactables.** All *(new)*. The water: "Sparkling. Unflavored. It was the wildest thing in the room." The
screen fades and the band is whole again: "The band drinks what did not spill. HP and AMP restored." It works every
time, like the fountain in the stacks. It is the only heal in the mansion. Without it the spill and the two
chokepoints send a careful band into the Dome at about half its HP. A
guitar: "An acoustic guitar. It has never been in an argument." The stack: "Three Denim Boys. The knots are
professional. One of them is humming a harmony."

### `ch03_dining_hall` 30x20
Backstage along the south edge, behind heavy white curtains on the `over` layer. The stage. A long glass table
with eight seated guests. A serving cart with a silver cover. Behind everything, the reinforced dome, and
through it the stars. After the boss the map is only used by CS3-33.

### `apartment` (reused)
Used by CS3-35 only. Warner's Chapter 2 entity gains `&& !flags.warnerLeft`. An armchair by the window is a
Chapter 3 object if the map has no chair there. Shannon and Pete are entities under `flags.shannonRescued`.

## Cutscenes

Shorthand as in `docs/DESIGN.md`: `say who "text"`, `set a`, and so on. Commands the engine does not have are
marked **[EXT]**. Portraits are `<who>_<mood>`. Bajonka is never seen doing anything: when a step says she is
somewhere, she is already sitting there, and when she acts it is inside a `blackout`. The BAJONKA command keeps
the same rule in a fight (Battle additions).

Three voices are drawn differently. The Librarian has one word, so everything else she says is a stamped slip
(an `insert` of paper, with `sfx stamp`). The potatoes speak in a small pale-green box with a jagged edge
(`window: "whisper"` **[EXT]**; fallback: the caption window, tinted). PAGE whispers in parentheses and small
type. Sticky does not speak: his lines are sounds, set in SFX type with no portrait.

### CS3-01 `ch03_start` (chapter entry) Toon 1
1. Black. `set chapter 3, flags.ch3Started`; `set vars.ch03SaveBase = vars.saveCount`; `party heal`; meter to
   25. `caption "THE NEXT NIGHT" style:tape`.
2. `teleport ch03_van`. Neon through the windshield. Phoenix in the driver's seat with the phone. Lucky beside
   them. Diego on the bench with the Strat. Warner on the floor with the sack and a Sharpie. Bajonka asleep on
   the snare case. In the back, the tarp. `camera fade in`.
3. `say narrator` "One day in orbit. One stop for gas. One stop Lucky made alone." *(new)*
4. Warner caps the Sharpie and holds up a potato. It has the band's spiral on it.
   `say warner portrait:warner_sorry` "That's twelve. Sorry. The last one's a little crooked." *(new)* /
   `say phoenix portrait:phoenix_deadpan` "My brain thinks we are selling potatoes with our name on them."
   *(new)* / `say lucky` "It's merch." *(new)* / `say diego portrait:diego_peace` "It's a limited run, man."
   *(new)*
5. Warner takes the thirteenth out of the cup holder. `say warner` "And this one. Somebody already did this
   one." *(new)* / `say lucky` "Who?" *(new)* / `say warner` "Sorry. I thought it was you." *(new)* Nobody
   follows it up. The potato goes in the sack with the rest.
6. `sfx tick_138`: under the tarp, thirteen uneven ticks, a gap, thirteen more.
   `say diego` "Is the van ticking, man?" *(new)* / `say lucky` "No." *(new)*
7. `say warner` "I'm first tonight. Rat Fight. Then you. Then the headliner. It's a double shift. Sorry."
   *(new)*
8. Control returns in the van. The side door leads to the dock.

The tarp is there from the first frame so that scene 16 is a payoff and not a trick. Lucky bought a drummer the
day after Warner said "until."

### CS3-02 `ch03_title` (`ch03_dock.onFirstEnter`) Toon 1
1. `card`: an asteroid, a crumbling library on it, one neon sign. Text: SLIME MONSTERS FROM OUTER SPACE /
   CHAPTER 3: THE MERCH TABLE INCIDENT / EAT THE RICH (LITERALLY). `music ch03_dock` starts on the card.
2. While the card is still up: `say lucky` "Pick one." *(new, brief)* The card does not pick. It leaves when
   it is done.
3. The dock. Phoenix is looking up at the sign: PUBLIC ARCHIVES & NOISE SHOWS, and under it (QUIETLY).
   `say phoenix portrait:phoenix_my_brain_thinks` "My brain thinks the parenthetical is a threat."
   *(new, brief)*
4. Control. Phoenix, Diego and Warner follow.

Lucky is talking to the title card. Phoenix is talking about the sign. The player hears an answer and nobody in
the band has broken the rule that only Lucky does this.

### CS3-03 `ch03_old_paper` (`ch03_library.onFirstEnter`) Toon 1
1. `camera pan` across the room: the shelves against the walls, the pit, readers in the corners. At the desk
   the Librarian stamps a book: `sfx stamp`, and the screen moves one pixel.
2. `say lucky portrait:lucky_grin` "I kind of love this room. The acoustics smell like old paper." /
   `say phoenix portrait:phoenix_tired` "My brain thinks we are going to have to pay for any books that get
   bled on."
3. The band walks to the desk. The Librarian does not look up. She stamps a slip and slides it across.
   `insert` (slip): "LOAD-IN. NOISE SHOWS: READING PIT ONLY. MERCH: YOUNG ADULT. BRING YOUR OWN TABLE." *(new)*
4. `say diego` "We don't have a table, man." *(new)* She points west without looking. A second slip:
   "TABLES: THE LIBRARY OF THINGS. THE ANNEX. THROUGH THE STACKS. QUIETLY." *(new)*
5. `say warner` "Sorry. Is there a faster way?" *(new)* `sfx stamp`. A third slip: "NO." *(new)*
6. `set flags.ch03_needTable`. Control. Tip toast: "Fetch a folding table from the annex. The stacks are west."

### CS3-04 `ch03_quiet` (`ch03_stacks.onFirstEnter`) Toon 1
1. The word fades in on the HUD, ten gray letters: S H H H H H H H H H. `say narrator` "The stacks. Somebody
   is listening." *(new)*
2. `say window:tip` "The Library is listening. Loud things light a letter. Ten letters is a Shush. Walking is
   quiet. Running is not." *(new)*
3. A Squeaky Cart rolls out of the 100s with two Silverfish riding it. `say phoenix` "My brain thinks that
   cart has never been oiled." *(new)* -> **`ch03_quiet_please`**.
4. After the win: the sting plays at a third of its volume. `say narrator` "Somewhere in the stacks,
   respectfully: Woo." *(new)* `set flags.shhTaught`. Every later win on a Library map plays the quiet sting
   and no line.

### CS3-05 `ch03_things` (`ch03_annex`, PAGE at the desk, first time) Toon 1
1. `say page` "(Welcome to the Library of Things.)" *(new)* / `say lucky` "We need a table." *(new)* /
   `say page` "(Do you have a card?)" *(new)*
2. `say phoenix portrait:phoenix_glasses_push` "My brain thinks I have a card. My brain thinks it is in bad
   standing." *(new)* / `say page` "(It says nine years.)" *(new)*
3. `say warner` "Use mine. Sorry. I study here." *(new)* `sfx stamp`.
4. `give folding_table` (toast "Got a Folding Table. Due in 14 days. It is on Warner's card.");
   `set flags.ch03_hasTable`.
5. `say page` "(We also lend instruments. Deposits are final.)" *(new)* `say window:tip` "The Library of
   Things lends gear for a deposit. It does not buy." *(new)* -> `shop ch03_things`.
6. `say page` "(Take the staff door. Please. You are a lot.)" *(new)* `set flags.ch03_staffDoor`.

### CS3-06 `ch03_set_table` (`ch03_ya`, the tape rectangle, with the table) Toon 1
1. `sfx table_clack`: the table unfolds on the tape. Diego empties the sack onto it. Thirteen potatoes, each
   one signed, glowing a little. `say narrator` "A folding table. Thirteen potatoes. No prices. Nobody knows
   what a potato goes for." *(new)*
2. `blackout`. In the dark: `sfx stool_scrape`, `sfx tin_clank`. The lights come up on Bajonka on a tall stool
   beside the pile, paws on a rusted cash box. `say narrator` "A stool. A cash box. The band owns neither."
   *(new)* She is a save point from here: "INITIAL HERE. DO NOT TOUCH THE BOX."
3. `say warner portrait:warner_sorry` "That's me. I'm on. Sorry." *(new)* / `say lucky` "You're opening for
   yourself." *(new)* / `say warner` "It's a double shift." *(new)* He leaves for the stage. He stays in the
   party and stops following. `set flags.ch03_tableSet`.
4. From the hall: a guitar and tape hiss. Control. The lobby save point closes when this one opens.

### CS3-07 `ch03_rat_fight` (`ch03_library`, entering with the table set) Toon 1
1. `music ch03_rat_fight`. Warner is alone on the stage with a beat-up guitar and a tape deck on the drum
   riser, screaming. The crowd headbangs in the reading corners, books in hand.
   `say narrator` "Rat Fight is Warner and a tape deck tonight. Some nights it is more people than that."
   *(new)*
2. A last chord, wrong on purpose. Warner goes down on his knees at the mic. `music null`. `wait 2000`: two
   seconds of nothing.
3. The Librarian is standing on the circulation desk. She points at the crowd. `word` **SHHHHHHHHH!** across
   the whole screen (`word_shh`, ten letters), `camera shake`.
4. `say crowd` "Woo." The line is set small, in the caption window: a whole room whispering.
5. Warner drags himself off stage, toward Sci-Fi/Fantasy, one hand over his mouth. -> CS3-08.

### CS3-08 `ch03_alibi` Toon 0
1. The doors swing open. Meter to 0: the color drains to the Toon 0 palette. Steven Alibi. A mechanic's
   jumpsuit. Thick-rimmed glasses. A guitar case.
2. He sets the case down. `word` **THUD** (`word_thud`), `camera shake`. The floorboard under the case cracks,
   and stays cracked (`set flags.ch03_boardCracked`; the tile is an entity with a `condition`).
3. Across the room, Lucky glows a faint, reverent pink (`sprite player lucky_glow`).
   `say lucky portrait:lucky_reverent` "Whoa. That's Steven Alibi. The guy behind Great Big Thing Crawling
   All Over Me."
4. Alibi watches Warner leave the stage. He takes out a small notepad and writes something down.
   `say narrator` "He writes something down. It is short." *(new)*
5. `set flags.alibiIn`. Control. Alibi stands by his case. Every exit answers, in Lucky's voice: "Not yet.
   That's Steven Alibi." *(new)*

### CS3-09 `ch03_the_foil` (interact, Alibi) Toon 1
1. `say lucky portrait:lucky_grin` "Hey, Steven. Huge fan of your analog drum machine rig on the Rust & Bile
   EP. I'm Lucky. We're the Slime Monsters, we're opening right before you."
2. He does not look at Lucky. He pops the latches. The guitar inside is solid, dull-gray osmium.
   `say alibi` "I know who you are. The biological anomaly band."
3. He looks up and adjusts his glasses. `say alibi` "Your guitarist relies entirely too much on fuzz to cover
   his sloppy phrasing, your bassist plays behind the beat, and you treat a gig like a therapy session instead
   of an audio engineering task."
4. `anim player bristle`: the pink goes jagged. Nobody speaks for one beat (`wait 600`).
5. `say lucky portrait:lucky_bristle` "Punk isn't about perfectly quantized drum machines, Alibi. It's about
   raw energy."
6. He lifts the osmium guitar with one hand. `say alibi` "'Raw energy' is an excuse for people who are too
   lazy to practice with a metronome. Music is math and pressure. Everything else is just a tantrum."
7. He walks past Lucky toward the green room. `say alibi` "Try not to bleed on the monitors when you have your
   tantrum tonight. They're vintage."
8. `sprite player lucky_rage`. Phoenix walks up behind Lucky holding a raw potato.
   `say phoenix portrait:phoenix_deadpan` "My brain thinks that guy sucks, but his cable management is
   probably incredible."
9. `set flags.metAlibi`. Control. Lucky stays magenta until the verdict. The door to Young Adult opens.

Each of Alibi's three charges becomes one rule of the set in scene 8: the fuzz, behind the beat, the therapy
session. He is right about all three and the fight makes the player feel it.

### CS3-10 `ch03_merch` (`ch03_ya`, entering after the foil) Toon 1
1. The table in Young Adult. `insert obj_potato_sharpie` (the logo frame): "The band's spiral, in Sharpie.
   Thick. Crude. Permanent." *(new)*
2. Phoenix is behind the table, dripping on a paperback, looking at the phone. `sfx phone_buzz`.
   **`insert` with the phone frame**: "EVICTION IMMINENT. THE TOWERS, UNIT 4. PAST DUE: $2,112." A second
   line prints: "TIME REMAINING: 20:00."
3. **[EXT]** `deadline { label: "EVICTION", seconds: 1200 }`. The tag on the HUD changes from EVICTION:
   PENDING to EVICTION: 20:00 and starts to count. `set flags.clockLive`. Phoenix carries DRAGGING from here.
4. `say phoenix portrait:phoenix_droop` "My brain thinks there is nothing we can do in twenty minutes that
   makes two thousand dollars." *(new)* / `say lucky portrait:lucky_rage` "So we play." *(new)*
5. `say narrator` "Bajonka has her paws on the cash box. The cash box is empty. She would like to see someone
   try." *(new)* -> CS3-11.

The comic's phone says 800 credits. The shipped Chapter 2 notice says $2,112, so this one does too.

### CS3-11 `ch03_first_whisper` Toon 1 to 2
1. Diego leans on the front of the table and tunes the Strat, unplugged. A small jagged green balloon rises
   from the pile. `say potato` "We are all slime."
2. Diego stops tuning. He looks around the empty aisle. He looks at Phoenix.
   `say diego` "Whoa. Did you just say something about the universal slime consciousness, man?"
3. Phoenix does not look up from the phone. `say phoenix portrait:phoenix_deadpan` "My brain thinks you've
   been inhaling too much amplifier dust."
4. Meter to 50. Diego leans in. `say potato` "Help us." / `say potato` "Rice is a more desirable side dish."
5. `say diego portrait:diego_peace` "Oh, wow. That's heavy. Have you guys considered that you're projecting
   your culinary insecurities onto the rice? You're a complex starch, man. You have value."
6. Toast: "Diego learned TALK. Vegetables first." `set flags.talkUnlocked`. The TALK column opens on Diego's
   PRACTICE page.
7. `camera pan` to the pile and back to the stool. Bajonka is looking at Diego. She was not before (`face`
   while the camera is away). `say narrator` "Bajonka is looking at Diego. It is not a kind look." *(new)*
8. `say diego portrait:diego_panic` "Phoenix, you gotta listen! The merch is telepathic! They have deep-seated
   self-esteem issues regarding their place on the dinner plate!"
9. Phoenix finally looks up. The gray is perfectly still. `say phoenix portrait:phoenix_deadpan` "Diego. We
   stole those from a fascist agricultural world. They are heavily irradiated. Your human brain is just
   lacking oxygen."
10. Lucky comes back down the aisle, pushing a cable into the guitar. `say lucky portrait:lucky_rage` "Get
    ready. Warner just threw up in the 'Sci-Fi/Fantasy' aisle, which means we're on in five. Sell a potato or
    we're sleeping in the van."
11. Lucky and Phoenix start toward the hall. Diego stays. `say potato` "He used a permanent marker. The ink
    burns." / `say diego` (small type, a whisper) "I hear you, little guys. I hold space for your pain."
12. Diego catches up. Control. The stage steps offer the set. The stool is the last save before it.

"He" is Warner. He is the only one who held the Sharpie.

### CS3-12 `ch03_double_shift` (`ch03_library`, the stage steps, [Start the set]) Toon 2
1. Checkpoint. Everyone to their marks. Warner pulls himself up the steps, gray in the face, sticks hanging. He
   drops onto the throne and rests his head on the snare.
   `say warner` (muffled) "I am going to die in a public library."
2. Diego plugs in. He keeps looking east. `say narrator` "Diego is looking at the merch table. The merch table
   is two rooms away." *(new)*
3. At the back wall: Alibi, arms crossed, notepad out. `say narrator` "Lucky has something to prove. It is
   standing at the back with a notepad." *(new)*
4. Lucky steps to the mic, magenta and bright. -> **`ch03_tantrum`**. The count-in is Lucky's and it is the
   comic's: "1, 2, 3, 4!"

### CS3-13 `ch03_verdict` Toon 1
The battle ends on the second shush. This follows it with no music.
1. Lucky is panting into the mic. Lucky looks left, then right, across the crowd (`face`).
2. At the back, Alibi has not moved. He shakes his head, slightly (`anim alibi shake`). He turns and walks to
   the green room.
3. `sprite player lucky_deflated`. `say narrator` "The magenta goes out like a pilot light." *(new)*
4. `say lucky portrait:lucky_deflated` "{speed:slow}...thanks."
5. Diego unstraps the Strat. `say diego portrait:diego_panic` "Hey man, keep the fuzz warm, I gotta go check
   on the merch. The psychic interference is getting really aggressive." He hops off the stage and jogs east.
6. Phoenix unplugs. `say phoenix portrait:phoenix_droop` "My brain thinks we are the worst band in this
   sector."
7. `set flags.ch03_setPlayed`. `camera fade out`. -> CS3-14.

### CS3-14 `ch03_argument` (`ch03_ya`) Toon 2
1. `teleport ch03_ya` with Diego as the player sheet. Meter to 50. He runs in. The table is untouched. Bajonka
   is on the stool with her eyes on him.
2. The balloons overlap now. `say potato` "We are all slime." / `say potato` "The Sharpie ink burns our porous
   skin." / `say potato` "Rice is the superior side dish."
3. `say diego portrait:diego_panic` "Okay, look, I hear your trauma about the ink, but you guys really need to
   stop internalizing this anti-tuber propaganda! Rice is a filler. You have potassium!"
4. The balloons pile up. The pile shifts. The potatoes roll together and the thirteen spirals line up into
   one (`anim obj_potato_pile gather`). `camera bend`. `say narrator` "The merch agrees with itself. All at
   once." *(new)*
5. `set flags.ch03_tuberStarted`. Checkpoint. -> **`ch03_great_tuber`**.

### CS3-15 `ch03_whack` Toon 2 to 1
The fight ends on Diego's last line, and its last event is this.
1. Diego throws his hands up. The headstock of the Strat catches the edge of the table. `word` **WHACK**
   across the whole screen (`word_whack`). Under the word the room is rearranged: the table on its side, the
   cash box on the floor, twelve potatoes across both aisles, one glow under the sci-fi shelves, and Bajonka
   sitting on the floor beside the box (`despawn` and `spawn` while the word covers the screen).
2. `say diego portrait:diego_panic` "Oh no! The merch! I'm sorry, little guys! The universe is chaotic!"
3. One potato rolls across the floor and bumps a black leather boot. `camera pan` up the boot. Alibi, carrying
   two analog drum machines. He looks down at the potato.
4. Diego is on his hands and knees (`diego_crawl`) scooping potatoes. Lucky and Phoenix come in from the hall
   and stop.
5. Alibi sets the machines down. `say alibi` "You bring stolen agricultural waste into a venue. You draw on it
   with markers. Your guitarist is having a psychotic break on the floor."
6. `say alibi` "You don't care about the craft. You just want an excuse to be loud. This is a joke."
7. `sprite lucky lucky_bruised`: the pink goes to a dull purple. Phoenix looks at the floor and pools
   (`sprite phoenix phoenix_melt`). `wait 800`.
8. Alibi picks the machines up and walks toward the stage. He steps over a potato without breaking stride.
   `say alibi` "Get this garbage out of my way before I start my set."
9. Toast: "New word: WHACK." `give word whack`. `set flags.tuberDone`. -> CS3-16.

### CS3-16 `ch03_rock_bottom` Toon 1
1. Diego stands and dusts off his knees. He has a handful of potatoes. `say diego portrait:diego_peace` "Hey
   man, don't listen to him. His aura is entirely focused on output instead of process. Also, I think we lost
   one under the sci-fi shelves."
2. `say lucky portrait:lucky_bruised` "Just... just pack it up, Diego. We're done."
3. The clock. **[EXT]** `deadline { runOut: true }`: if any time is left, the tag spins down to 0:00 in two
   seconds, with `sfx tick`. If it already reached zero, nothing moves. `sfx phone_buzz`. **`insert` with the
   phone frame**: "EVICTION FINALIZED: PLEASE VACATE." The tag reads EVICTION: FINALIZED.
4. Only if the band holds the number (`damage_number`, from the Riot Solo): Lucky takes the phone.
   `say narrator` "Lucky types a number into the rent portal. It is the biggest number Lucky has." *(new)* The
   insert shows the field fill in: "AMOUNT: {var:bestSwing}". Then, in system type: "PAYMENT DECLINED: NOT A
   CURRENCY." *(new, brief)* Lucky keeps the number. Chapter 12 still needs it.
5. Phoenix takes the phone back. `say phoenix portrait:phoenix_deadpan` "My brain thinks we are officially
   unhoused."
6. `set flags.evictionFinalized`. Lucky carries BRUISED from here. Control, as three. Warner is asleep in a
   reading corner with the stick bag under his head. Tip toast: "Pack up the merch."

The number is the player's own best swing from the Riot Solo, the one the key item is named for. The portal
answers in system text and does not give in.

### CS3-16b `ch03_under_the_shelves` (interact, the gap under the sci-fi shelves) Toon 1
1. `say narrator` "Something under the shelves is glowing. It is not hiding. It is just under there." *(new)*
2. `insert obj_potato_sharpie` (the handwriting frame): "\"We are all slime.\"" It is the insert from the end
   of Chapter 2: the same sprite and the same handwriting. Twelve potatoes have a spiral. This one has words.
3. `say diego portrait:diego_peace` "There you are, little guy." *(new)* `set flags.littleGuyFound`;
   `inc vars.ch03_potatoes`.

The player picks up six of the twelve on the floor. Each time they do, Phoenix or Diego picks up another, so
the count moves by two. The stage edge refuses until the twelve are packed: Lucky: "Pack it up first." *(new)*
The thirteenth is optional. If the player sits down without it, Diego arrives at the stage edge last, with dust
on his knees and one hand in his jacket.

### CS3-17 `ch03_stage_edge` (`ch03_library`, the stage edge, [Sit down]) Toon 1
1. The room is mostly empty. Behind the band, on the stage, Alibi plays his machines: `music ch03_alibi_set`
   has been running since the player came back in. It is cold and it is perfect. The word on the HUD shows
   nine lit letters and holds.
2. The band sits on the lip of the stage with their backs to him. Bajonka is at the end of the row with her
   chin on her paws. Diego is eating a potato.
3. The phone lights Phoenix red from below. `say phoenix portrait:phoenix_droop` "My brain thinks I should
   start looking for a durable cardboard box near a heating vent."
4. Lucky puts a hand on Phoenix's shoulder. `say narrator` "Lucky puts a hand on Phoenix's shoulder. The hand
   is pink. It is not very bright." *(new)* Nobody says anything. `wait 1500`. -> CS3-18.

### CS3-18 `ch03_briefcase` Toon 1
1. `say promoter` (name plate: VOICE) "A tragic flaw of the Vanguard economic system. Creative labor is vastly
   undervalued."
2. The Promoter comes through the door from Sci-Fi/Fantasy. Trench coat. A glowing blue cigarette.
3. He sets a metal briefcase on the stage beside Phoenix. `word` **CLICK** (`word_click`). It opens on rows of
   glowing credit chits. Phoenix's gray stands up in sharp little peaks (`anim phoenix perk`).
   `say narrator` "Exactly enough for Phoenix's rent. And then some." *(new, from the comic's staging)*
4. Lucky stands and puts themself between the briefcase and the Promoter. `say lucky portrait:lucky_bristle`
   "You. The Eclipse bureaucrat. We didn't sign your stupid forms last time, and we aren't signing them now."
5. `say promoter` "This isn't a recruitment drive. This is an independent contracting gig. We have a
   time-sensitive emergency."
6. The clipboard comes out (`anim promoter clipboard`). `say promoter portrait:promoter_clipboard` "A
   high-ranking human Eclipse officer was recently purchased from a local Vanguard for-profit prison by a
   syndicate of billionaire aristocrats."
7. `say promoter` "They are hosting a gala at an orbital mansion tonight. The main course is our officer. They
   are going to cook him."
8. Diego stops with the potato halfway to his mouth. `say diego portrait:diego_panic` "Whoa. That is the
   darkest possible vibe, man. Cannibalism is fundamentally un-chill." He is still holding the potato. Nobody
   remarks on it.
9. The clipboard and a pen are held out. `say promoter` "We need your band's specific brand of 'acoustic
   destruction' to breach the mansion's shielding. Blow the mansion. Save the officer. Keep the cash. Just
   sign the contractor waiver."
10. `say lucky` "I'm a musician, not a mercenary" and the box closes on the last word (`collapse`, the way
    Dad's line is cut in the pod bay).
11. `camera pan` to Phoenix. Phoenix is looking into the briefcase. The gray is trembling. `camera pan` back.
    `music` ducks. No line.
12. **The clipboard.** A `choice`: **[Sign it]** / **[Slap it]** / **[Read it]**. [Slap it] is gray; its hint
    reads "Phoenix is looking at the briefcase." *(new)* [Read it] is gray; its hint still reads "Lucky does
    not read clipboards."
13. [Sign it]: `sprite player lucky_glow`: the pink softens to a steady, protective glow. Lucky takes the
    clipboard out of his hand, signs without looking (`sfx scribble`) and shoves it into his chest
    (`anim promoter collared`). `say lucky` "Fine. Where's the mansion?"
14. `give contractor_waiver` (toast "Signed the Contractor Waiver. Nobody read it."); `give the_briefcase`
    (toast "Got The Briefcase. Phoenix has it. Phoenix will keep having it."). The money counter does not
    move. `set flags.ch03_signedBlind`. DRAGGING and BRUISED lift. Phoenix's follower sheet becomes
    `phoenix_case`.
15. `say promoter` "The coordinates are in section nine. Section 4A remains open, should your feelings
    change." *(new)* / `say lucky` "They won't." *(new)* He leaves the way he came.
16. Control, as three. The stacks and the shop are open one last time. The dock ends part one.

In Chapter 2 the slap was the only live option. Here it is on the menu and it is dead, and the menu says why.
Lucky hates the Eclipse exactly as much as last night. The only thing that changed is where Phoenix is looking.

### CS3-19 `ch03_warner_leaves` (`ch03_dock`, entering after the briefcase) Toon 1
1. A shuttle is at the stop with its door open (`obj_shuttle`). The timetable says ON TIME. Warner has the
   stick bag on his shoulder.
2. `say warner portrait:warner_sorry` "That's mine. Sorry. Midterms." *(new)* / `say lucky` "Tonight?" *(new)*
   / `say warner` "It's the last one out." *(new)*
3. `say diego portrait:diego_peace` "Go crush it, man. Education is a process." *(new)*
4. Warner gets one foot on the step and turns around. `say warner` "Hey. Lucky. Back in Duluth, people are"
   *(new)* and he stops. The box stays open on the unfinished line for a full second. / `say lucky` "People are
   what." *(new)* / `say warner` "...People are excited. About the band. Sorry. That's my shuttle." *(new)*
5. `say narrator` "Warner had a second half of that sentence. He takes it with him." *(new)*
6. The door shuts. `sfx thruster`. The shuttle leaves on time. `party remove warner`; toast "Warner left. On
   time."; `set flags.warnerLeft`.
7. `sprite player lucky_deflated`. `say narrator` "The drum slot is empty again. Lucky goes pale. Not magenta.
   Pale." *(new)*
8. `say diego` "So who's on drums, man?" *(new)* / `say lucky portrait:lucky_deflated` "...Get in the van."
   *(new)* Control. Bajonka is in the van's side door: the last save of part one.

Warner's first two lines of step 4 are new. What he does not say is the bible's: he nearly says it, and does
not.

### CS3-20 `ch03_little_guy` (the van door, [Get in]) Toon 1 to 2
1. Checkpoint. Diego has the sack. He stops at the seed cart. `say diego` "They don't want to be merch, man.
   They told me." *(new)* / `say phoenix portrait:phoenix_deadpan` "My brain thinks those are the only thing
   we own." *(new)* / `say lucky` "We own a briefcase." *(new)* / `say diego` "The sign says leave one."
   *(new)* He sets the whole sack on the cart.
2. The brass flap of the book return opens. An arm in a studded leather sleeve comes out with a stamp.
   `sfx stamp`, `camera shake`. On the sack, in red, over VANGUARD PROPERTY: ACCESSIONED. The arm goes back in.
   `take raw_cosmic_potatoes`; toast "The potatoes belong to the Library now."; `set flags.ch03_sackGiven`.
3. `teleport ch03_van`. Lucky at the wheel, steady pink, both hands. Phoenix in the back holding the briefcase
   like a life preserver. Bajonka beside Phoenix. Diego in the passenger seat, buckling in.
4. If `littleGuyFound`, Diego takes one potato out of his jacket and sets it in the cup holder. If not:
   `say narrator` "Diego went back for one. It was under the sci-fi shelves. It was the one with the
   handwriting." *(new)*
5. He pats it. `say diego portrait:diego_peace` "Buckle up, little guy. We're going to go fight some
   billionaires."
6. `give little_guy` (toast "Little Guy is in the cup holder."); `set flags.littleGuy`. `sfx thruster`. The
   van leaves the dock.
7. `card`: stars, and far off a white shape that is not a castle. Text: EAT THE RICH (LITERALLY). Nobody says
   anything to this one. It did not pick. It did both.
8. `set flags.ch03_midpoint`; `save { prompt: "INITIAL HERE. THERE IS A SECOND HALF." }`. -> CS3-21.

### CS3-21 `ch03_yachts` Toon 1
1. `set flags.ch03_secondHalf`. `teleport ch03_approach`. `music ch03_yachts`. The mansion, and the yachts
   along it. The van crosses toward it, put-putting.
2. `teleport ch03_van`, in transit. Phoenix is piloting with both hands and the hands are shaking. Lucky is in
   the back, by the tarp. `say narrator` "Phoenix took the wheel an hour ago. Lucky went in the back and has
   not said why." *(new)*
3. `say phoenix portrait:phoenix_terrified_impressed` "My brain thinks if we so much as scratch the paint on
   one of these yachts, I will be legally required to sell my vital organs on the Vanguard black market."
4. -> CS3-22. There is no parking scene. The mansion has a service airlock and the van is told where to go.

### CS3-22 `ch03_turtlenecks` Toon 2
1. The back of the van. A flat box that came with the briefcase: "WARDROBE (MANDATORY)." *(new)* Bajonka is
   sitting on an amp. She is wearing a very small black turtleneck.
2. `give black_turtleneck` with `equip` to Lucky, Phoenix and Diego. What each was wearing goes back in the
   bag. Their sheets change: black turtlenecks and AR glasses. Lucky's glasses have three lenses.
3. Lucky fights the collar. The pink keeps coming up through it and being pushed back down
   (`anim player collar`). `say lucky portrait:lucky_collar` "I hate this. Whatever happened to aristocrats
   wearing powdered wigs and capes? Why do the mega-rich just look like they're hosting a software keynote?"
4. Diego does a few light stretches. `say diego portrait:diego_peace` "I don't know, man, I'm kind of vibing
   with it. It feels very aerodynamic. It really reduces the drag on my aura."
5. `say phoenix portrait:phoenix_glasses_push` "My brain thinks I look employed." *(new)*
6. `say narrator` "Bajonka's turtleneck was tailored. Nobody asks by whom." *(new)*
7. `set flags.ch03_disguised`. Tip toast: "THE COLLAR. Lucky's SLIME riffs are closed until it comes off."
   -> CS3-23.

### CS3-23 `ch03_secret_weapon` Toon 2
1. `sfx dock_clunk`. Phoenix puts the van into auto-dock. `say phoenix` "Okay. We're docked. But since Warner
   had to go back to Duluth for midterms, how exactly are we going to achieve 'acoustic destruction' without a
   drummer?"
2. Lucky smiles, jagged and pink (`portrait:lucky_grin`), and walks to the tarp. `say lucky` "Don't worry. I
   bought a secret weapon at the pawn shop."
3. `music null`. The tarp comes off (`despawn obj_tarp lift`). **Sticky.** A rusted tin-can robot out of a
   1950s monster movie. Dents. A glistening, half-clear residue all over him. Wooden drumsticks glued to his
   claws. `camera flash`.
4. `say diego` "Whoa. Retro. What's his deal?" Diego touches the chest plate. `word` **SCHLUCK**
   (`word_schluck`). His hand stays. He pulls. His arm stretches and his feet slide (`anim diego stuck`).
5. `say diego portrait:diego_panic` "Oh. Wow. That is... incredibly sticky."
6. Lucky crosses their arms. `say lucky` "Yeah. The pawn shop guy had no idea why. We just call him Sticky.
   Don't hug him."
7. Diego puts a foot on the chassis and pulls. `word` **POP!** (the Chapter 1 word). He falls backward into
   Phoenix.
8. Sticky's eyes come on: a dull, flickering yellow. `say sticky` "WHIRRR-CLANK-SQUEEEAAAK."
9. His arms blur. Thirteen-eight on the side of the snare case: `music ch03_sticky_case`, one bar, looping.
   **The drill.** The beat lamp appears over the dialogue box with thirteen pips, grouped 3 3 3 2 2.
   `say window:tip` "Sticky counts THREE, THREE, THREE, TWO, TWO. The bright pips are his accents. Tap along
   if you like." *(new)* A tap on an accent lights its pip. Nothing is scored and nothing is failed. Confirm
   after a full bar moves on. It is skipped under `?fast=1` and `autoAdvance`.
10. `say phoenix portrait:phoenix_baffled` "My brain thinks that is the least groovy thing in the universe."
11. `say phoenix` "My brain thinks we had four dollars." *(new)* / `say lucky` "He took a guitar pick and a
    drink ticket." *(new)*
12. Lucky picks up the guitar case. Three eyes glow pink through three lenses. `say lucky` "His programming is
    fried. He physically can't play in 4/4 time. We're just going to have to lean into it and play math-rock
    tonight. Grab the amps. It's time to eat the rich."
13. `party add sticky` at Lucky's level, with one jammy for every level from 9 unspent; toast "Sticky joined.
    Don't hug him."; tip toast "Sticky has jammies to spend. PRACTICE is in the menu."; `set flags.stickyJoined`.
    Control in the van. The save point on the amp runs TINKER and bakes the first Challah.

The pick and the drink ticket are everything the hat held at Zerkel Pit. Lucky kept them for a year and spent
them on a drummer.

### CS3-24 `ch03_oil` (`ch03_service.onFirstEnter`) Toon 1
1. The white corridor. Diego's hand truck leaves a thin black line on the floor behind it.
   `say phoenix` "My brain thinks we are leaving evidence." *(new)* / `say diego` "It's a vintage amp, man. It
   expresses itself." *(new)*
2. Three Floor Units come around the corner in formation, following the line. `say narrator` "Three floor
   units. They have found a stain. It is the best day of their lives." *(new)*
3. -> **`ch03_spill`**. After it, `run ch03_after_fight` (the sting, below).

### CS3-25 `ch03_back_door` (interact, the sealed door) Toon 1
1. "GREEN ROOM. ACCESS FROM INSIDE ONLY." `say lucky` "The hired band is on the other side of this." *(new)* /
   `say phoenix` "My brain thinks it only opens from the side we are not on." *(new)*
2. `say lucky` "Then we go in the front. Like guests." *(new)* / `say diego` "What about him, man?" *(new)* /
   `say lucky` "He stays with the amp. Nobody looks at an appliance." *(new)*
3. A Floor Unit rolls up to Sticky, stops and dips its front edge. `say narrator` "A floor unit pays its
   respects." *(new)* `say sticky` "CLANK."
4. **[EXT]** `party bench sticky`: he stays in the band and earns XP, and is not on stage until load-in.
   Diego leaves the hand truck. `set flags.backDoorFound`. The staff door to the gala opens.

### CS3-26 `ch03_keynote` (`ch03_gala.onFirstEnter`) Toon 0
1. A sliding glass airlock. Meter to 0: white, gray, black and one green. `music ch03_keynote`. Bajonka sits
   at the band's feet at the back of the crowd, in her turtleneck, facing the stage like everyone else.
2. On the round stage: JEFFREY LASERSTEIN. Pale. A white chef's coat over a black turtleneck. A headset mic.
   Hands steepled. `say laserstein` "For centuries, the culinary world has been limited by traditional
   biology. But tonight, we transcend."
3. `say laserstein` "Tonight, we ask the question: What if our protein was... disruptive? What if our meal
   was ethically sourced from the Vanguard penal system?" `sfx golf_clap`.
4. Phoenix has the briefcase against their chest. `say phoenix` (small type, a whisper) "My brain thinks this
   entire room should be legally classified as a haunted house."
5. `say lucky portrait:lucky_collar` "I am going to enjoy breaking his windows. Bajonka, go scout the green
   room. We need to neutralize the hired band so we can get the amps in."
6. `blackout`, short: the house lights dip for the next slide. In the dark: `sfx slide_click`. The lights come
   up on a pie chart behind Laserstein, and on an empty patch of floor where Bajonka was.
   `say narrator` "The next slide is a pie chart. Bajonka is not in the room." *(new)*
7. Lucky turns around. Diego is not there either. `say lucky` "Wait, where did Diego go?"
8. `set flags.keynoteSeen`. Control as Lucky, with Phoenix following. Laserstein keeps pacing. The stage gives
   one more line each time it is read, all *(new)*: "We don't say 'eat.' We say 'onboard.'" / "The future is
   farm to table. The farm is a prison." / "Please hold your disruption until the end."

**Saying it.** The first guest Lucky talks to offers a `choice`: **[Say "synergy"]** / **[Say nothing]**.
`say lucky portrait:lucky_collar` "...Synergy." *(new)* / `say guest` "Deeply." *(new)*
`set flags.ch03_saidSynergy`. Nothing gates on it. In CS3-32 Lucky claims to have said it either way, and the
player knows whether that is true.

### CS3-27 `ch03_investor` (`ch03_gala`, the hors d'oeuvres table) Toon 1
1. Diego is at the table, eating an appetizer that floats. A Tech-Bro slides in beside him, AR glasses
   flashing. -> `scene networking`. The player is Diego. The scene opens on four lines that are not choices:
   `say techbro` "Great networking synergy tonight, brother. I'm leveraging orbital real estate. What's your
   primary vertical?" / `say diego` "Oh, hey man. Vertical? Like... standing up? I play guitar." /
   `say techbro` "Love the metaphor! 'Playing guitar.' So you're a disruptor in the acoustic-data space. Are
   you seeking series-A funding for a new platform? Pitch me." / `say diego` "Well... I mean, I have been
   thinking a lot recently about, like... the profound emotional trauma of agricultural starch."
2. The pitch (UI and presentation, `NetworkingScene`). It ends when the ROI bar is full, or on its own after
   ten exchanges.
3. `say diego portrait:diego_peace` "It's all about cosmic potato empathy, man. They internalize the
   propaganda that rice is the superior side dish. We have to elevate the tuber's self-worth."
4. The Tech-Bro takes Diego by both shoulders. `say techbro` "Emotional starch? That is incredible ROI!
   Reprogramming the psychological baseline of the agricultural sector? What's your blockchain?! How do I buy
   in?!"
5. He presses a card into Diego's hand. `give trunk_fund_card` (toast "Got a business card: THE TRUNK FUND.").
   `insert`: "THE TRUNK FUND. Heavy stock. A gold edge. No name and no number. On the back, small: WE WILL BE
   IN TOUCH." *(new, seed)*
6. Lucky takes Diego by the back of the turtleneck and drags him away from the table. `say lucky` "He's not
   taking investors right now! Come on, Steve Jobs, Bajonka found the green room." The name is the comic's. It
   is what Lucky calls Diego in a black turtleneck, once (call 2).
7. Back on the gala floor, three again. `set flags.networked`. If the bar was filled by play and not by the
   mercy rule: `give green_drink 2`, toast "He gave Diego a gift bag. It is mostly bag."

### CS3-28 `ch03_synergy_triad` (`ch03_hall`, the green room door) Toon 1 to 2
1. The white corridor. The door: GREEN ROOM, and under that, THE SYNERGY TRIAD. Bajonka is sitting beside it.
2. Lucky puts the side of their head against the door. Through it, small jagged balloons:
   `say voice1` "Mi-mi-mi, synergy and growth..." / `say voice2` "Ope, a little flat there, Brent. Let's
   pivot our frequency."
3. `say lucky portrait:lucky_collar` "It's them. The Denim Boys from Wisconsin. The Vanguard's favorite
   corporate acoustic ambient trio. I hate these guys so much."
4. `say phoenix` "My brain thinks one of them was at Palmer's." *(new)* / `say lucky` "I know which one."
   *(new)*
5. Lucky reaches for the door panel. Pink shows at the collar. `say lucky` "Alright, let's rush them. Diego,
   grab the tall one with the beard. I'll take" and the lights go out on the last word: `blackout`.
6. In the dark, in order: `sfx door_whoosh`. **[EXT]** `word` **SWOOSH!** drawn over the black. `say voice1`
   (muffled) "Hey now!" `word` **R-R-R-RIP!** `say voice2` (muffled) "Ope! Just gonna squeeze right past ya"
   and it breaks off: "augh!" `word` **THUD.** Then quiet. Then one bark, professional (`sfx bark_pro`).
7. The lights come up. The door is open. Bajonka is sitting in the doorway. -> CS3-29.

### CS3-29 `ch03_crime_scene` Toon 2
1. `camera pan` into the room. Sparkling water on the floor. Acoustic guitars on their sides. In the corner,
   three men with impressive mustaches, stacked like cordwood, bound and gagged in their own denim jackets.
   If the band has ever called her (`flags.bajonkaUsed`): `say phoenix portrait:phoenix_my_brain_thinks`
   "My brain thinks we did not see this one either." *(new)*
2. `say diego portrait:diego_panic` "Bajonka... how did you tie those knots without thumbs?"
3. `say narrator` "Bajonka offers no explanation." *(new, from the comic's staging)*
4. Lucky steps over a Denim Boy to the back-door access panel. `say lucky` "Don't ask questions. Let's get the
   gear inside before the billionaires get hungry."
5. `sfx door_unlock`. `set flags.denimDown, flags.backDoorOpen`. -> CS3-30.

### CS3-30 `ch03_loadin` Toon 1
1. `camera fade`. The gear comes through the green room and onto the back of the dining hall stage, behind
   heavy white curtains.
2. Diego hauls the rusted, sticker-covered amp into place. It leaks. `say narrator` "The amp puts a little oil
   on a floor that has never met oil." *(new)*
3. Sticky clanks in behind the kit. `say sticky` "WHIRRR-CLANK." His sticks hover over the snare. **[EXT]**
   `party field sticky`: four on stage again. `set flags.ch03_loadedIn`.
4. Control backstage. Bajonka is in the green room doorway: "INITIAL HERE. BEFORE THEY GET HUNGRY." A crack in
   the curtains: "Take the stage? [Take the stage] / [Not yet]".

### CS3-31 `ch03_main_course` ([Take the stage]) Toon 1
1. Checkpoint. Lucky is at the crack in the curtain. The pink is boiling at the collar. `say lucky` "Quiet.
   Laserstein is bringing out the main course."
2. `camera pan` through the curtain. The glass table. Eight guests. The dome and the stars. Laserstein beside
   a serving cart. He whips off the silver cover: `sfx cloche`.
3. Shannon Crackers, horizontal over a glowing blue laser rotisserie. A battered leather jacket. Sensible
   shoes. Arms crossed as far as the restraints allow. Under the cart, in the shadow: a dog that could pass for a mop.
4. `say laserstein` "I present to you... the ultimate disruptive protein. A high-ranking officer of the
   Eclipse of Liberation, marinated in her own defiance."
5. Behind the curtain: `say lucky portrait:lucky_collar` "That's Professor Crackers." *(new)* /
   `say phoenix` "My brain thinks the clipboard said 'him.'" *(new)* / `say lucky` "The clipboard's never met
   her." *(new)*
6. `say shannon` "You talk like a guy who pays a million credits a year to have someone else chew his food.
   Just turn the lasers on, Jeff."
7. A Vanguard waiter with a silver tray. Under a glass cloche, a lumpy, glowing purple truffle.
   `say truffle` "I demand to contact the ambassador! I am an organism of culture! You cannot shave me over
   this colonial ruffian!"
8. `say shannon` "You're serving me with a talking mushroom? I wouldn't be caught dead next to this much
   pretension."
9. Behind the curtain: `say diego` "That mushroom is in a lot of pain, man." *(new)* -> CS3-32.

### CS3-32 `ch03_inner_truth` Toon 1 to 2
1. The curtains drop. `word` **WHOOSH** (`word_whoosh`). The band, plugged in. Lucky rips the turtleneck off
   (`anim player rip`) and the pink bursts out. `take black_turtleneck` from Lucky; what Lucky wore before goes
   back on. The lock on Phoenix's and Diego's lifts with it, and they keep theirs on. Meter to 50. Toast: "The
   collar is off. Lucky learned SPLATTER." `set flags.splatter`.
2. The table gasps. Shannon squints past the lasers. `say shannon` "Lucky? Is that you?"
3. Lucky strikes a pose with the guitar. `say lucky portrait:lucky_grin` "Hey, Professor Crackers. We're here
   for the rescue. How did you like our tech-bro infiltration?"
4. `say shannon` "It was terrible! Your projection was incredibly weak, your posture screamed 'imposter,' and
   your underlying motivation was entirely unconvincing!"
5. `sprite player lucky_deflated`. `say lucky portrait:lucky_deflated` "I was wearing the glasses! I said
   'synergy'!"
6. `say shannon` "Wardrobe doesn't replace the inner truth of the character, Lucky. I expected better. Now
   please shoot something, I'm getting warm."
7. `set flags.ch03_domeStarted`. A silent checkpoint (`{"checkpoint": true}`). `sprite player lucky_rage`.
   `say lucky portrait:lucky_rage` "Fine. Let's do some inner truth. 1, 2, 3, 4!" The count is the battle's
   count-in. -> **`ch03_dinner_service`**. A retry opens at the count (Shop and save scripts, Resuming).

### CS3-33 `ch03_vacuum` Toon 3
The fight ends on Lucky's chord, and its last event is this.
1. The shockwave crosses the room (`obj_shockwave`). The glass table flips. `word` **KRRR-CRACK!**
   (`word_krrr_crack`) across a web of glowing fractures. `camera tear`: the UI frame tears. The dome goes.
2. `music null`, and every sound with it. Everything drifts. The guests' turtlenecks inflate into escape
   bubbles, each with a logo, and bob away. `say narrator` "There is no air. Everybody is holding what they
   had." *(new)*
3. Shannon is still strapped to the rotisserie, turning slowly. Sticky takes hold of the frame. The word
   SCHLUCK appears with no sound. He pulls it apart. `say narrator` "Sticky takes hold of the rotisserie. The
   rotisserie does not get a vote." *(new)*
4. `blackout`: the mansion's power dies. In the dark: `say narrator` "Somebody has put a door where the hole
   was." *(new)* The stars come up on the van's side door, jammed open against the breach, airlock light
   green. Bajonka is sitting in the doorway.
5. Everyone kicks for the door. Phoenix has the briefcase. Diego has the amp by its strap. Shannon has the
   dog under one arm. `sfx gasp` as each one crosses, and with the first gasp the sound comes back.
6. Through the rear window: a yacht unfolds from the side of the mansion and jumps. `camera flash`.
   `say narrator` "A yacht leaves. It does not look back." *(new)*
7. Past the window, slowly: a second dog like him, in a security vest, tumbling, lanyard trailing. The camera holds on
   it for two seconds. Nobody in the van is looking that way. `set flags.ch03_mopSeen`.
8. `set flags.domeDown, flags.shannonRescued`. -> CS3-34.

### CS3-34 `ch03_rent` Toon 1
1. The van, headed home. `music four_dollars`. Shannon is in the passenger seat with her shoes on the dash.
   The dog is on the floor between the seats.
2. `say shannon` "Notes. Lucky: you found it at the end. Diego: lovely stillness. Phoenix: breathe. The robot:
   I have no notes. I do not know what that was." *(new)* / `say sticky` "CLANK."
3. Phoenix opens the briefcase and holds the phone over it. **`insert` with the phone frame**: "THE TOWERS,
   UNIT 4. PAST DUE: $2,112. PAYMENT RECEIVED." Then the fees print one at a time, and the glow in the
   briefcase drops a step with each, all *(new)*: "LATE FEE: $211." / "RE-LEASING FEE: $300." / "CONVENIENCE
   FEE: $89." / "FEE FEE: $40." / "TOTAL: $2,752. THANK YOU FOR YOUR YIELD."
4. The briefcase is empty. `take the_briefcase`; `take eviction_warning`; `give rent_receipt`; toast "The
   Briefcase is empty. It was exactly enough, and then some. The landlord took the some."
5. The tag changes: RENT DUE: 30 DAYS. `set flags.rentPaid`. `say phoenix portrait:phoenix_tired` "My brain
   thinks I am housed. My brain thinks it is for thirty days." *(new)*
6. `sfx phone_buzz`. "AUTOPAY: ON." `moneyTick` to 4. Nothing happens if the band holds $4 or less.
   `say phoenix portrait:phoenix_deadpan` "My brain thinks it always leaves four." *(new)* -> CS3-35.

### CS3-35 `ch03_stinger` Toon 0
1. `teleport apartment`. Night. `music unpaid_bills`, low. Meter to 0. The band comes in. Shannon walks past
   all of them and sits down in the armchair.
2. `say shannon` "I'll take the chair. I have been horizontal all day." *(new)* / `say phoenix` "My brain
   thinks she lives here now." *(new)* / `say lucky` "For how long?" *(new)* / `say shannon` "Until the
   Eclipse files my extraction paperwork. So. A while." *(new)*
3. Beside the armchair, where there was nothing: a dog. `say shannon` "This is Pete. He sat under that
   rotisserie all night. He never left my side." *(new)* / `say diego portrait:diego_peace` "Good dog, man."
   *(new)* / `say narrator` "Pete has a lanyard. Nobody reads the lanyard." *(new)*
4. `blackout`. In the dark: `say narrator` "Bajonka's eyes narrow." *(new, brief)* The lights come up. Bajonka
   is sitting in the middle of the room, facing Pete. Pete is facing the wall.
5. `set flags.ch3Complete`. `camera fade out`. `caption "NEXT: BATTLE OF THE BANDS"`.
6. `save { prompt: "INITIAL HERE TO END CHAPTER 3", pages: true }`: the last initial keeps the agreement's page count true. `nextChapter`.

Pete was posted under the cart to guard the main course. Shannon thinks he stayed out of loyalty. Both dogs
were on the staff board in the service corridor: SECURITY, TWO UNITS, MOP CLASS. One of them is still out
there.

### Sidequest scripts

**OVERDUE.** The community board in the Library: "AMNESTY WEEK. RETURN ANYTHING. NO QUESTIONS. (ENDED
YESTERDAY.)" It has tabs: "OVERDUE ANYWAY? TAKE ONE." *(new)*
- `ch03_overdue_take` (interact): `say phoenix portrait:phoenix_glasses_push` "My brain thinks I have had a
  book out since college." *(new)* / `say lucky` "Which book." *(new)* / `say phoenix` "My brain thinks it is
  about money." *(new)* `choice` **[Take a tab]** / **[Leave it]**. Taking: `give tab_overdue`,
  `give overdue_book`, `set flags.ch03_overdueTaken`. The book: PERSONAL FINANCE FOR THE RECENTLY GRADUATED.
  "Due nine years ago. Chapter one is highlighted. The rest is not." *(new)*
- The job: carry it to 332.024 in the stacks and shelve it with no Shush on the way. While the book is
  carried, a Shelver cart patrols the 300s (not an enemy; a hazard that lights letters within three tiles),
  and any Shush, on the map or in a fight, is the Librarian reading the date stamp.
- `ch03_overdue_shelve` (the gap at 332.024): `sfx book_slide`; `take overdue_book`. On the end of the shelf
  is a roll of stickers. `give sticker_shhhh`; toast "Got the SHHHH sticker. The tab is settled.";
  `set flags.ch03_overdueDone`.
- `ch03_overdue_caught` (a Shush with the book): an arm in a studded sleeve comes out between two shelves,
  takes the book, opens it and stamps it. `sfx stamp`. A slip: "LATE. 3,285 DAYS AT $0.10. $328.50." *(new)*
  `take overdue_book`; `give library_late_fee`; `set flags.ch03_overdueCaught, flags.ch03_overdueDone`.
  `say phoenix portrait:phoenix_droop` "My brain thinks that is still less than rent." *(new)*
- It can be taken in scene 4 and again in scenes 12 and 13. It is closed between Rat Fight and the incident.
  If it is still open at the dock the book stays with Phoenix: "Still due."

**LINER NOTES.** The local-music shelf in the Library: "LOCAL MUSIC. Three records. Somebody has filed them by
regret." *(new)* `ch03_shelf` reads them in order and gives one credit each, key items of one kind:
- The Rust & Bile EP: "GREAT BIG THING CRAWLING ALL OVER ME. ENGINEERED BY S. ALIBI. BASS: DALE NIXON."
  `give credit_ch03`. This is the chapter's own credit.
- A split 7-inch from the Belt: "CROP ROTATION / (SIDE B IS BLANK). BASS (D. NIXON)." `give credit_ch02`.
- A dollar-bin compilation: "CEDAR AVENUE, VOL. 4. TRACK 9. BASS: DALE NIXON." `give credit_ch01`.
- The first credit read anywhere runs the bible's rumor: `say diego` "Dale Nixon played on my cousin's record,
  man. Cool guy." / `say lucky` "You met him?" / `say diego` "No." If the set has been played:
  `say phoenix portrait:phoenix_droop` "My brain thinks Dale Nixon would have played that cleaner."
  `set flags.ch03_linerNotes`.
- The second and third records are catch-up copies. The bible gives every credit a second spot one chapter
  later, and Chapters 1 and 2 shipped before the thread existed, so nothing in them gives a credit yet.

**SMALL PLATES.** The staff board in the service corridor: "SMALL PLATES. TRAY 6. UNATTENDED. THE PLATES HAVE
OPINIONS. TAKE A TAB." *(new)*
- `ch03_small_plates_take`: `choice` **[Take a tab]** / **[Leave it]**. `give tab_small_plates`;
  `set flags.ch03_smallPlatesTaken`.
- `ch03_small_plates` (Tray 6 on the hors d'oeuvres table, after CS3-27, with the tab): `say narrator` "Three
  canapés on a tray. They are discussing you." *(new)* -> **`ch03_small_plates`** (Battles).
- On a win: one jammy each for Lucky, Phoenix, Diego and Sticky; toast "JAMMY +1. The tray is empty. It left
  on its own."; `set flags.ch03_smallPlatesDone`. It closes at load-in.

### Shop and save scripts

`shop ch03_things` opens the Library of Things.

Every Chapter 3 save point carries `script: "ch03_save"`: the standard three steps (the sneeze, "Bajonka holds
out the clipboard.", the prompt) with two additions.
- **The contract.** Once, when `vars.saveCount >= vars.ch03SaveBase + 3`, before the prompt:
  `say lucky` "Was this always this thick?" *(new, brief)* / `say phoenix` "My brain thinks it grows a page
  every time she sits down." *(new, brief)* / `say lucky` "Then stop sitting down." *(new, brief)* /
  `blackout`; in the dark `say narrator` "Bajonka sits down." *(new, brief)*; the lights come up and she is
  sitting on it / `say narrator` "One page." *(new, brief)* `set flags.ch03_thickSeen`. The Band Agreement's
  description gains its page count from here on: "Legally binding. Initialed by a dog. {var:contractPages}
  pages." `ch03_save` sets `vars.contractPages = 3 + vars.saveCount + vars.bajonkaPages` every time it runs,
  so the count is true. Until now it was set once, at the audition.
- **The new page.** With `flags.bajonkaPageDue`, the first time only, before the prompt: `say narrator` "There
  is a new page on top. It is already filled in, in very small print. There is a line at the bottom." *(new)*
  `set flags.bajonkaPageSeen`. Every time, a save that is initialed ends on "Saved to PAGE {slot}. You
  initial the new page too. Bajonka sneezes." *(new)* in place of the shipped toast, and clears `flags.bajonkaPageDue`. DECLINE
  leaves the page due. Lucky still does not read it.
- **Sticky's bench.** With Sticky in the party: Challah and, once, TINKER (Party and progression).

`ch03_after_fight` runs from every on-map enemy's `onDefeat`, the way `ch02_after_fight` does. It holds the
whispered "Woo." (CS3-04), the two sting lines (Battle additions, The sting) and the jammy toast.

**Resuming.** A save taken inside a scene comes back through its map's `onEnter` hook, the way
`ch02_barn_enter` restarts the breach.
- `ch03_ya_enter`: with `ch03_tuberStarted` and without `tuberDone`, it runs `ch03_tuber_retry`. Diego is alone
  and the pile is already one. `say narrator` "The merch agrees with itself. Again." *(new)* -> the fight.
- `ch03_van_enter`: with `ch03_midpoint` and without `ch03_secondHalf`, it runs CS3-21. This is how a midpoint
  save continues, and a midpoint save made on part one's build continues the same way.
- `ch03_dining_hall_enter`: with `ch03_domeStarted` and without `domeDown`, it runs `ch03_dome_retry`. The
  curtains are down and the collar is off. `say shannon` "From the top. And this time, mean it." *(new)* /
  `say lucky portrait:lucky_rage` "1, 2, 3, 4!" -> the fight.
- The checkpoints at the stage steps, the van door and the curtain are taken before their scenes start. A load
  puts the band back at the prompt.

`ch04_start` is added to `src/engine/Chapters.js` as a stub (the Chapter 4 card and TO BE CONTINUED), the way
`ch03_start` was.

## Battle additions

Everything in `docs/DESIGN.md`'s battle system and in Chapter 2's additions stands. This chapter's additions
follow. The roadmap says which later chapters reuse them, and each one ends with that line.

### The SHHH meter
A map may carry `"noise": { "word": "SHHHHHHHHH", "decay": 2 }`. The word is the meter: ten gray letters, and
loud things light them from the left. It is one meter on the field and in battle. A fight opens with the
letters the map had lit and hands back what it has left.

- **Where it is drawn.** On the field, at the top left of the explore HUD. In battle, under the Punk meter
  (x 152..248, y 24..32). A lit letter is white. The tenth is red.
- **What is loud, in battle.**

  | Action | Letters |
  |---|---|
  | STRUM | 1 |
  | A riff with a `freq` that hits one target once | 2 |
  | A riff with a `freq` that hits everyone, or hits several times | 3 |
  | A Sync | 4 |
  | A word | 4 at Punk 1, 6 at Punk 2, all ten at Punk 3 |
  | A riff with no `freq` (a scan, a heal, a buff), ITEM, TALK, BAIL, BAJONKA | 0 |
  | TUNE | puts one out |
  | The end of every round | puts two out (`decay`) |

  A riff may carry `"loud": n` to override its row, and `"silent": true` means `"loud": 0`. Warner's Crash is
  `"loud": 3`: it is a cymbal. Pseudopod Slap is `"loud": 1`: it is wet. Enemies are quiet unless a move says
  `"loud": n`.
- **The Shush.** At ten letters, as soon as the action that lit the tenth has resolved: the word fills the
  screen (`word_shh`, the comic's ten letters) with `camera shake`. Then:
  - every band member is **SHUSHED** until the end of the next round,
  - the Punk meter loses 25,
  - every enemy with the trait `loud` is DAZED for a round, because she does not play favorites,
  - the meter empties, and `inc vars.ch03_shushes`.

  A Shush is a setback. It is never a loss.
- **On the field.** Running lights a letter every four tiles. A creaky board lights one. A Squeaky Cart or the
  Shelver lights one a second while the player is within three tiles. Standing or walking puts one out every
  two seconds. Ten letters on the field is a Shush too: the word, a 1.2 second freeze, and every enemy within
  eight tiles switches to `chase`. A fight that starts inside that chase starts with the band SHUSHED.
- **Exempt.** An encounter with `"noise": "stage"` draws the word with a paper slip over it and lights
  nothing. The set is the only one.
- **Under test.** `__slime.noise = n | 'off' | null` sets the letters or turns the meter off.
- **Acceptance.** With four on stage, two riffs and two STRUMs a round reach the tenth letter on the last
  action of round two. Four riffs a round are shushed in the middle of round two. Three STRUMs and a TUNE a
  round never grow the word. The player is supposed to count letters.

Chapter 5's embargo reuses the meter with another word and another penalty.

### TALK
Diego's ★ node on the TALK branch, learned in CS3-11. In his command window TALK takes BAIL's place: STRUM,
RIFF, NOISE / ITEM, TUNE, TALK. Diego does not walk out of a conversation. Anyone else can still BAIL.

- **Who can be talked to.** An enemy with a `talk` record whose tag Diego can reach. The ★ node reaches
  `grew`: vegetables, fruit, fungus. The tier 1 node Sincerity adds `person`. Anything else is gray on the
  target cursor: "It did not grow, man." A person, without Sincerity: "People are harder, man."
- **The record.** `"talk": { "bar": "PRIDE", "start": 80, "max": 100, "tag": "grew", "states": [ ... ],
  "leave": "..." }`. A state is what the enemy is saying right now. It is printed over the enemy when Diego's
  turn comes. Each state has three **handles**, short labels on a list: LISTEN, AGREE, REFRAME and so on. One
  handle fits the state.
- **A fit** lowers the bar by the state's number (25 to 40), plays Diego's line and moves the enemy to its
  next state. **A miss** raises the bar by 10 and the enemy answers. The answer is the hint. The state stays.
- **At zero** the enemy walks away: its `leave` text, full XP, no money. A boss's bar ends the fight the way
  its script says.
- **The bar** is drawn under the enemy's name in pale green, with its label. An enemy with a `talk` record
  still has HP and can still be beaten the ordinary way, unless its record says it has none.
- **It costs nothing, it is silent and it ends Diego's turn.**
- **Mercy.** After two misses in a row on one state, the handle that fits is marked with a small potato. On
  EASY it is marked from the start.
- **My Brain Thinks** on a talkable enemy reads its state in plain words. With Second Opinion it also names
  the handle. Phoenix was listening the whole time.
- **Complex Starch** (tier 1, 4 AMP, silent) is an entry at the bottom of the same list: any ordinary enemy
  below half HP walks away, talkable or not. Full XP, no money. Above half it is gray: "It is not ready to
  hear that, man."
- **Sincerity** (tier 1, passive) opens `person`. A person who is talked down pays half again.
- **The model.** `model.act(id, { cmd: 'talk', target, handle })`. `tests/battle.test.mjs` passes the handle
  directly. `__slime.talk = 'fit' | 'miss' | null` forces the result under test.

The roadmap reuses TALK in Chapters 4 and 8.

### BAJONKA
The command Chapter 2 planted at the dock (`flags.bajonkaSummon`). It is Lucky's and it is built here. The rules
are the rider's (`docs/chapters/CH10_BRIEF.md`): the lights go out, THUD, one of them is gone, and it costs a
page.

- **Where it is.** Lucky's command window keeps its six commands. BAJONKA is a seventh, drawn as a legend on
  the window's top edge: the cancel key and the name, `X: BAJONKA`. Cancel does nothing at the top of a
  command window today. On Lucky's window it opens MANAGEMENT, a list in the RIFF submenu's window with one
  row: BAJONKA, and `1 PAGE` where a riff shows its AMP. The rider adds a row under it in Chapter 10. Nobody
  else has the legend, and if Lucky has no turn nobody can call her.
- **The recipe** is the dock's, the same every time it is used in the game: the question, the lights go out,
  THUD in the dark.
  1. Text: "Lucky says her name." *(new)*
  2. The question. A target with a voice says its `dog` line over its own head. The default is the comic's:
     "Hey... is that a dog?" A target with no voice turns to the wings and gets the `?` emote.
  3. The lights go out: the battle's own `blackout`, 300 ms. In the dark, `word` **THUD.** in white on black,
     `sfx thud_word`, `camera shake 300`. The song plays on underneath, ducked.
  4. The lights come up on the result. Bajonka is not on the stage and was not. She has no battle sprite.
  5. The result's line, and then `say narrator` "One page." *(new, brief)* It is the line from the save
     point.
- **Stacked.** A target drawn at 32 pixels that is not the last enemy standing is out of the fight. It is at
  the back of the audience on its side, tied with a bow and tagged (`fx_stacked`), and it stays there. The
  default line: "{name} is stacked. Like cordwood." *(new)* To the model it has fallen: every hook that fires
  on a fall fires, the group's XP and money are paid as usual, and whatever a script would bring back still
  comes back.
- **Served.** Anything drawn bigger than that, anything marked `boss` and the last enemy standing get a
  contract. A stack of paper lands at its feet (`fx_contract`) and it is **READING**: it loses its next turn.
  The default line: "{name} has been served. It reads." *(new)* On the lost turn: "{name} turns a page."
  *(new)* A forced action in a script is not a turn and is never lost. She takes one of them or she buys a
  turn. She does not finish a fight for the band.
- **What she does not touch.** A `fixture`: the Smart Pane, the Laser Emitters, THE DOME. It is gray on her
  cursor: "It is part of the building. The building did not sign." *(new)* So is a target that is already
  READING: "It is still on page one." *(new)*
- **Her cursor says which.** While it is on a target the name plate adds STACK or SERVE.
- **The cost.** No AMP. Lucky's turn. One page: `inc vars.bajonkaPages`, and the Band Agreement is a page
  longer. The target's id goes on the end of `vars.bajonkaLog`, with a star if it was served, for whoever
  reads the agreement in Chapter 7.
- **One call a page.** The new page has to be initialed before she comes again. `set flags.bajonkaPageDue`:
  the legend goes gray, and its reason is "There is a page to initial." *(new)* Initialing at any save point
  clears it (Shop and save scripts). A checkpoint does not. So she is one call between save points, and a band
  that walks back to initial can call her again. Every call is a page and every walk back is another. The
  more the band leans on her, the thicker the agreement gets, and the rider is its last page.
- **It is silent.** It lights no letters. On a map with a word, when the lights come up: "The word does not
  light. Nobody heard a thing." *(new)* SHUSHED, DEAF, BRUISED and THE COLLAR do not close it. A BAJONKA turn
  adds nothing to the Punk meter.
- **Locks.** An encounter can lock it like any command. SMALL PLATES does. QUIET, PLEASE does not draw the
  legend at all.
- **Teaching.** The first time Lucky gets a command window with the legend live, which is the first
  chokepoint in the stacks, the legend slides onto the edge of the window. `say lucky` "That wasn't on there
  yesterday." *(new)* / `say phoenix portrait:phoenix_my_brain_thinks` "My brain thinks a lot happened at the
  dock." *(new)* / `say window:tip` "X: BAJONKA. The lights go out. One of them is gone. It costs a page."
  *(new)* `set flags.bajonkaTaught`. If Phoenix is down their line is skipped.
- **The first call**, after "One page.": `say phoenix portrait:phoenix_deadpan` "My brain thinks we did not
  see that." *(new)* / `say lucky` "Nobody did." *(new)* `set flags.bajonkaUsed`. Once.
- **The model.** `model.act(id, { cmd: 'bajonka', target })`. `model.commands(id)` gains a seventh entry
  marked `legend`, and `model.targetsFor(id, 'bajonka')` marks each target `stack`, `serve` or gray with its
  reason. The scene plays the dark. `__slime.bajonka = 'ready' | 'due' | null` sets the charge under test.
- **Acceptance.** One call takes a chokepoint from three enemies to two, and that fight costs the band about
  a third less HP. The fights are tuned without her. No fight in the chapter can be won by her alone, and no
  enemy loses more than one turn to her between two saves.

The rider reuses it in Chapter 10, and Chapter 9's beam grays it with every other command.

### Bars
- **A bar in place of HP.** An enemy may carry `"bar": { "id": "INSECURITY", "start": 100, "max": 200,
  "win": 0, "lose": 200 }`. It has no HP. A hit on it is not damage: the battle script receives the hit as an
  event and decides what it means. The bar is drawn under the enemy's name, always, with its label.
- **Stage bars.** An encounter may draw up to two bars on the lip of the stage, between the band and the
  audience (y 86..92): a label, a bar, a number. The Dome draws SHIELD on the left, white and falling, and
  DONENESS on the right, orange and rising. The script owns both.

The roadmap lists these for Chapters 4 and 5. They are built here because both bosses need them.

### The 13-step grid
Sticky cannot play in four. Whenever he is on stage the fight's song is in thirteen: `battle_138` for ordinary
fights. Scripted fights name their own.

- **The song.** A song may set `"beatsPerBar": 13` and `"accents": [1, 4, 7, 10, 12]`: three, three, three,
  two, two. A step is an eighth note. At 150 BPM a step is 200 ms and a bar is 2,600 ms.
- **The lamp** draws thirteen pips in five groups, and the first pip of each group is bright. It is Sticky's
  lamp now. His battle sprite hits on every accent.
- **The crash** is step 1. GUITAR SWING, Lock In and everything else that reads the drummer reads Sticky.
- **A grid action** is a riff with `"grid": true`. After the player picks it and its target, the lamp doubles
  at the centre of the screen, the last two steps of the running bar count in, and one bar plays. The player
  taps confirm on the accents. Each tap is judged against its accent with the TIMING window. The first accent
  always lands: it is the one. Each accent that lands is one hit and prints its sound over the target, in the
  comic's order: **CLANG**, **SPLAT**, **BAM**, **WHIRR**, **CRASH!**
- **Thirteen-Eight** (3 AMP) is the grid attack: up to five hits at POW 40 on one target. **Math Rock** is a
  grid action too: each accent that lands releases its group's hits (3, 3, 3, 2, 2).
- **Lean Into It** (tier 1): an accent that is missed still does half.
- **TIMING.** AUTO lands every accent with no taps. WIDE is plus or minus 180 ms, and the two-step groups are
  400 ms apart, so on WIDE any steady tapping lands most of the bar.
- **The model stays pure.** The scene resolves the taps and passes `taps: [true, true, false, true, true]`.
  `__slime.grid = 'all' | 'none' | [1, 1, 0, 1, 1] | null` forces them. With `autoAdvance` on and `grid`
  unset, a grid action lands every accent.
- **The count-in.** Lucky still counts "1, 2, 3, 4!" Sticky comes in on thirteen anyway. Nobody corrects
  either of them.

The roadmap reuses the grid in Chapters 4, 10, 11 and 12.

### DAMPENED and cracks
An enemy with the trait `dampened` is built for four-four. The Smart Pane and the Dome have it.
- A hit on it from anyone but Sticky does a tenth: "The glass hums it back. It is rated for four-four."
  *(new)*
- Every accent Sticky lands on it sets a **crack**, five at most, drawn on the target. His STRUM sets one.
- A bandmate's hit on a cracked target spends one crack and lands in full: "It goes in through the crack."
  *(new)*
- GUITAR SWING on the crash and Math Rock ignore the trait. They are on his beat.
- **Odd Accent** (tier 1, 4 AMP, POW 130) does half again against shields and DEF buffs, as PROGRESSION says.
  A `dampened` target counts as a shield, and the hit sets a crack.

Sticky opens it and the band goes in. Nobody's damage is enough alone, his least of all.

### SPLATTER, COATED and four Syncs
`docs/DESIGN.md`'s rule stands: only slime can Sync.
- **SPLATTER** (Lucky, a ★ node on SLIME, learned in CS3-32): free and silent. One bandmate who is not slime
  is **COATED** for three rounds. It does not end Lucky's turn, once a round, like Long Leg.
- A COATED member counts as slime. Diego's `noSync` trait ("The slime has not met him yet") is removed in
  CS3-32. Phoenix is slime already, so a Phoenix Sync needs only the other half coated.
- A Sync record gains `"parts": { "lucky": "play_fast", "diego": "nice_phrasing" }`. It is listed when both
  partners own their part. It is gray, with the reason, until the partner who is not slime is COATED: "Diego
  is dry." *(new)*

| Sync | Pair | Parts | AMP, each | Effect |
|---|---|---|---|---|
| No Guitar Solo Necessary | Lucky + Diego | Play Fast + Nice Phrasing | 6 | All enemies, HIGH, POW 200. |
| Math Rock | Lucky + Sticky | Power Chord + Thirteen-Eight | 5 | A grid action. Thirteen hits at POW 25, random targets. |
| Rhythm Section | Phoenix + Sticky | Lock In + Odd Accent | 6 | Single, LOW and PHYS, POW 240. The band gets TEMPO UP for 2 rounds. |
| Low End, Man | Phoenix + Diego | Drone Note + Hold Space | 6 | The band takes half damage for a round. Every enemy gets TEMPO DOWN. |

The effects are PROGRESSION's. The AMP costs are this spec's. Math Rock and Low End, Man need only tier 0
parts, so every player has two Syncs in the Dome. The other two need tier 1 nodes: Play Fast for one, Lock In
and Odd Accent for the other.

### Statuses

| Status | Effect | Dur. | Cure |
|---|---|---|---|
| **SHUSHED** | RIFF, NOISE and Syncs are gray: "She is looking right at you." STRUM does half. ITEM, TUNE, TALK, BAIL and BAJONKA work. | to the end of the next round | none |
| **DRAGGING** (Phoenix; field) | Phoenix acts last in every round. LOW riffs gain 10%: they are playing heavy. Lock In never triggers. | while the clock is live | the briefcase |
| **BRUISED** (Lucky; field) | ATK down 20%, no crits, Punk gains halved. Lucky's sheet is `lucky_battle_bruised`. | from the incident | the briefcase |
| **COATED** | Counts as slime for Syncs. A pink overlay on the battle sprite. | 3 rounds | n/a |
| **STUCK** | Loses its next turn. | 1 turn | n/a |
| **READING** | An enemy BAJONKA served loses its next turn: "{name} turns a page." | 1 turn | n/a |
| **NOTED** | ATK up 20%: "She gave a note. It was a good note." | 3 rounds | n/a |
| **HECKLED** (shipped) | ATK down 20%. In the Dome, a heckled member who TUNEs takes the note: HECKLED becomes NOTED. | 3 rounds | TUNE, in the Dome |
| **OUT OF TUNE** (shipped) | In the set, Diego's cannot be cured: "It is not that kind of out of tune." | the set | none |

**Field statuses from a script.** Chapter 2's field statuses came from the map. `fieldStatus { who, id }` and
`fieldStatus { who, clear: true }` set and lift one from a script, with the follower sheet swap. DRAGGING and
BRUISED are carried this way. They are stored under `vars`.

### Locked commands, with the reason
`bailReason` becomes a general rule. A command, a branch or a single riff can be gray with a line that says
why. A lock can come from an encounter (`"locks": [ ... ]`), from a status, or from something worn.
- **THE COLLAR.** While Lucky wears the Black Turtleneck, the SLIME branch is gray (Pseudopod Slap, Bristle,
  Long Leg, Flying Squirrel): "It is under the collar." *(new)* Lucky's crits do not inflict SLIMED. Phoenix
  and Diego wear theirs with no lock.
- **SHUSHED** grays RIFF, NOISE and every Sync.
- The set, THE SPILL and SMALL PLATES each name their own, under Battles. SMALL PLATES is the one fight
  that locks BAJONKA.

The roadmap lists locked commands for Chapter 4. They are built here.

### The sting
- A map may carry `"winSting": "quiet"`: the sting at a third of its volume. The four Library maps do.
- `win_sting_138`: the sting starts in four, falls down the stairs in thirteen and lands on its feet. It plays
  once, on the first win with Sticky on stage, which is THE SPILL. Then `say lucky` "Better." It is the shipped
  line from the pod bay. `set flags.sting138Once`.
- The next win plays the ordinary sting. `say lucky` "It went back." *(new, brief)* `set flags.stingWentBack`.

### Who is on stage
- `party bench sticky` and `party field sticky`: a benched member stays in the band, earns XP, is listed in
  the menus ("With the amp.") and is not on stage or in the follower line.
- An encounter may list `"only": ["diego"]`. Everyone else is off stage for that fight and still earns its XP.
- Warner is a guest exactly as in Chapter 2, and the player controls him in every fight he is in.
- On a Library map the count-in is drawn small and in parentheses: "(1, 2, 3, 4.)" *(new)* The set is the
  exception. It is counted at full size.

## Battles

Numbers are starting points. Each fight is simulated in the build the way `docs/DESIGN.md` simulated the hub,
and the targets below are the acceptance test: an ordinary fight costs 15 to 30% of the party's HP pool and
lasts two to four rounds. The targets are met without BAJONKA. Enemy records, moves and scan lines are under
Enemies.

**`ch03_quiet_please` QUIET, PLEASE (scripted, the meter's tutorial).** A Squeaky Cart and two Silverfish
against Lucky, Phoenix (not yet DRAGGING), Diego and Warner, all controlled. Punk 1. Background `stacks`.
Losable. BAIL is gray: "It has the aisle." *(new)* The BAJONKA legend is not drawn: this fight teaches one thing.
- `onStart`: text "The cart has one bad wheel. It is the loudest thing in the building. It knows." *(new)*
  Toast: "Every riff lights letters. STRUM lights one. TUNE puts one out."
- The cart's first turn is scripted: **Squeak** (`"loud": 3`). Text "The cart squeaks. That one is on the
  cart. It counts anyway." *(new)* The player sees the other side light the band's word.
- The word reaches four letters: toast "Ten letters is a Shush. Count them."
- The word reaches eight: `say phoenix` "My brain thinks she is standing up." *(new)* Toast: "Two letters
  left. The end of a round puts two out."
- The first Shush: after the word, toast "SHUSHED. RIFF and NOISE are closed until the end of the next round.
  The cart lost a turn too." `set flags.shhTaught`. If the fight is won with no Shush the toast never shows
  and CS3-04 sets the flag.
- Reward: 50 XP fixed, $7.

**The stacks, three chokepoints.** `ch03_silverfish` (three Silverfish, 22 XP, $5), `ch03_late_fees` (two Late
Fees, 24 XP, $8), `ch03_cart_and_fish` (a Squeaky Cart and two Silverfish, 24 XP, $7). 70 XP and $20 between
them, each paid as `fixedXp`. They hold the corridors and cannot be walked around, as in the Belt. What care
buys is the start: a player who walked comes into each fight with a dark word, and a player who ran comes in
with half of it lit. The first of the three that the player reaches teaches BAJONKA (Battle additions). In
each of them she can stack one, and the last one standing reads.

**`ch03_card_catalog` THE CARD CATALOG (optional).** One enemy, 64 px, HP 520, in a dead end off the 000s.
See Also calls a Silverfish, two at most. Every fourth round it is Misfiled: DAZED, the opening. 30 XP, $12.
It leaves one open drawer with a Zine in it: "SEE ALSO: ZINES." *(new)* BAJONKA serves it. A Silverfish it
called can be stacked.

**`ch03_tomato` THE HEIRLOOM TOMATO (optional).** One enemy, HP 640, in the seed alcove. Before CS3-11 it can
only be fought. From `talkUnlocked` it can be talked to: PRIDE, 80.

| State | It says | Fits | Diego says | Misses, and its answers |
|---|---|---|---|---|
| HERITAGE | "I am an heirloom. I have papers." | ADMIRE, 40 | "That's a real lineage, man." | CORRECT "You're a fruit, man." / "I KNOW what I am." EXPLAIN "I had a van once." / "Was it certified?" |
| THE DRAWER | "Nobody checks out a tomato." | RELATE, 40 | "Your cousins are on our merch table, man. Nightshades. They get lonely too." | FIX "You should advertise." / "I am not a brand." JOKE "Ketchup." / "Get out." |

All *(new)*. Its `leave`: "The tomato rolls home. The drawer closes itself. It is breathing slower." 20 XP either way. $6 if it is beaten and nothing if it is talked down
(`flags.ch03_tomatoTalked`). It is the first place in the game where being kind costs money. BAJONKA serves
it: it is alone.

**`ch03_tantrum` THE SET.** One enemy, THE READING ROOM (64 px, HP 360, a mood enemy: the crowd in the reading
corners with their books up). Lucky, Phoenix, Diego and Warner, all controlled. `noFlee`, `noLose`, Punk 2,
music `band_red_star_vanguard` (the title is never said), background `library`, `"noise": "stage"`. The
count-in is Lucky's, at full size.

The one rule: **every input gets worse, and each one gets worse the way Alibi said it would.**

- **Lucky, the therapy session.** Magenta (`lucky_battle_rage`). TUNE and ITEM are gray: "Lucky will not stop
  to tune." *(new)* Every riff costs one more AMP each round: +0, +1, +2, +3. When Lucky cannot pay for
  anything: text "Lucky has nothing left but volume." *(new)* STRUM always works.
- **Diego, the fuzz.** His first action steps on the pedal: text "Diego steps on the fuzz. It covers
  everything. It covers the notes." *(new)* He is OUT OF TUNE from there and nothing cures it. Nice Phrasing
  never gets its bonus. Every third turn of his is lost: "Diego is looking east." *(new)*
- **Phoenix, behind the beat.** DRAGGING, as on the field: last in every round, heavy, never locked in.
- **Warner, the double shift.** The lamp shows where the beat should be. Warner is not on it. His crash lands
  off the lamp by up to 60 ms in round 1, 120 in round 2 and 180 from round 3, early or late, and a timed
  action is judged against the hit he actually makes. Text, round 2: "The lamp says one thing. Warner says
  another. Warner is the one holding sticks." *(new)* From round 2 Hold the Beat fails: "Warner is not
  holding the beat. The beat is holding Warner." *(new)* TIMING: AUTO still lands.
- **Alibi** stands at the back of the audience with his notepad. Every lost turn, every miss, every timed
  action off the crash and every round Lucky is out of AMP adds one to `vars.alibiNotes`, thirteen at most, and
  he writes (`anim alibi note`). Text, once a round at most: "Alibi writes something down." *(new)* There is
  no meter. The player watches him write.
- **BAJONKA** is open, and it is wasted the way everything else is. The room is 64 pixels, so it is served:
  "The Reading Room has been served. It was reading anyway." *(new)* It loses one Page Turn. Alibi adds one
  to his notes: "Alibi watches the lights come back on. He writes something down." *(new)*
- THE READING ROOM cannot fall before the finale: its HP stops at 1. Its moves are small: Page Turn (NOISE 30:
  "Somebody turns a page. Loudly. On purpose."), Shuffle (TEMPO DOWN on all, which lands once Warner slips).
  A wipe stands everyone back up at 1 HP.
- **The finale**, at the end of round 4: a forced action. `word` **KRRAAANNNG!** (`word_krraaanng`) across
  the screen. `music null`. Two seconds of nothing. The slip over the room's word tears off, all ten letters
  light at once and the word runs off the end of its own meter: `word` **SHHHHHHHHHHH!** (`word_shh_long`,
  the comic's twelve letters). -> `win`. No sting plays. CS3-13 follows in the silence.
- **The crowd bank.** `vars.crowdBank` gains 20, plus 5 for each timed action that landed on Warner's real
  crash, to a ceiling of 40. The room liked it. Alibi did not. He is not the room.
- Reward: 20 XP fixed, $0.

**`ch03_great_tuber` MID-BOSS: THE GREAT TUBER.** One enemy, thirteen potatoes agreeing: 48 px, then 64, then
96. Diego alone (`"only": ["diego"]`). `noFlee`. Punk 2. Music `ch03_great_tuber`. Background `young_adult`.
Losable; the checkpoint in CS3-14 is the retry and it opens on the fight. The room's word is live and opens
with eight letters lit. The argument did that.

The one rule: **it gets bigger when it is hit.**

- It has no HP. Its bar is INSECURITY: it starts at 100, the fight is won at 0 and lost at 200.
- **Any hit**: text "It internalizes that." INSECURITY +15, and it grows one size, to three. A word counts
  double. Nothing does damage.
- `onStart`: Diego's first action is scripted, and it is a STRUM, out of habit. INSECURITY 115. It grows.
  `say diego portrait:diego_panic` "Whoa. Sorry. It internalizes everything, man." *(new)* Toast: "Hitting
  it makes it bigger. TALK." The ninth letter is lit now, so one more riff is a Shush.
- **States.** It says the state's line at the top of each round in the whisper window, thirteen voices at
  once. A fit moves it to the next state and the four go around.

| State | It says | Fits | Diego says |
|---|---|---|---|
| SLIME | "We are all slime." | AGREE, 25 | "We are, man. All of us. Even the ones who drew on you." *(new)* |
| THE INK | "The Sharpie ink burns our porous skin." | HOLD SPACE, 25 | "I hear you, little guys. I hold space for your pain." |
| RICE | "Rice is the superior side dish." | REFRAME, 30 | "Rice is a filler. You have potassium!" |
| HELP | "Help us." | LISTEN, 30 | "Okay. I'm here, man. Take your time." *(new)* |

- **Misses**, all *(new)*, each +10. SLIME: EXPLAIN "Technically you're a tuber, man." / "WE ARE ALL SLIME."
  CHEER UP "Hey, slime is great!" / "You are not listening." THE INK: FIX "It'll wash off, man." / "It said
  PERMANENT. Twice." EXCUSE "He said sorry." / "He always says sorry." RICE: AGREE "Rice is pretty good,
  man." / "WE KNEW IT." CHEER UP "Don't think about rice." / "We only think about rice." HELP: FIX "What do
  you need me to do?" / "WE DO NOT KNOW." REFRAME "Maybe you don't need help, man." / "Help us."
- **Its turn.** If nothing has reached it since its last turn, Spiral: INSECURITY +10. "It talks itself back
  up." *(new)* If Diego talked to it, hit it or reached it with his kit, it listens instead: "It is listening."
  *(new)* A miss already costs 10 and does not cost a Spiral too. While the bar is above 100, Chatter
  costs Diego 6% of max HP at the end of the round, 8% at full size: "Thirteen voices. All of them are
  worried." *(new)*
- **A Shush**: INSECURITY +15. "It thinks she means it." *(new)* Diego is SHUSHED, which leaves TALK open.
- **Diego's own kit works on it.** In this fight Hold Space and Positive Vibration can target the Tuber. Hold
  Space: the bar cannot rise for two rounds. Positive Vibration: the bar drops 10. Raw Potato, if he owns it:
  Diego heals 40% and the bar drops 20. "Diego eats a raw potato in front of the Great Tuber. It has never
  felt so chosen." *(new)*
- **The finish.** At 40 or less a fourth handle appears at the top of the list: VERSATILE. `say diego
  portrait:diego_panic` "You can be mashed! You can be fried! You are versatile! Stop letting the Vanguard
  dictate your culinary self-worth!" The bar goes to 0. He throws his hands up on the last word. -> `win`,
  and the fight's last event is CS3-15's WHACK. No sting plays.
- **Loss.** At 200: "The Great Tuber spirals. It fills Young Adult." *(new)* Or Diego is talked into the
  floor. `onLose: gameover`.
- **Never hitting it.** If the only hit of the fight is the scripted one: `set flags.ch03_tuberFlawless`, and
  the WE ARE ALL SLIME sticker is on the floor among the potatoes afterward.
- **No BAJONKA.** The command is Lucky's, and Lucky is not on stage. She is on the stool, looking at Diego.
- Reward: 85 XP fixed, $0, and the word WHACK.
- **Tuning** (Diego at level 11, NORMAL). A player who reads the lines wins in four or five rounds, five with
  Hold Space once, and never drops below half HP. A player who guesses wins in about ten, with the potato
  mark's help. Hold Space is the guesser's friend: for two rounds a miss costs nothing. Six hits lose it.
  Level does not matter: nothing in the fight reads ATK.

**`ch03_spill` THE SPILL (scripted, the grid's tutorial).** Three Floor Units against Lucky (THE COLLAR),
Phoenix, Diego and Sticky. Punk 1. Music `battle_138`. Background `mansion_service`. BAIL is gray: "The oil is
yours." *(new)* Losable. BAJONKA is open: Sticky's first bar comes before Lucky's turn, and two units teach the
grid as well as three.
- `onStart`: text "Three floor units. One stain. They form a line." *(new)* Sticky is first on the SETLIST in
  round 1 whatever the roll says. Toast: "Sticky's THIRTEEN-EIGHT. Pick it, then tap the bright pips: THREE,
  THREE, THREE, TWO, TWO."
- After his first bar, by how many accents landed. Five: "Thirteen. On its feet." Three or four: "It falls
  down the stairs. It lands." One or two: "It falls down the stairs." All *(new)*. Toast: "Every accent is a
  hit. The first one is free."
- `onRound(2)`: toast "Lucky is in a collar. SLIME is closed. The guitar is not."
- First GUITAR SWING: toast "The crash is step one now. Swing on Sticky's CLANG."
- `onWin`: `set flags.gridTaught`. The sting is `win_sting_138`, and Lucky says "Better."
- Reward: 40 XP fixed, $0. "Nobody here carries cash." *(new)*

**The service corridor, two chokepoints.** `ch03_pairing` (a Sommelier Drone and two Floor Units, 30 XP) and
`ch03_pane` (the Smart Pane and a Floor Unit, 30 XP). $0 each. The pane is `dampened`, and the first hit that
it hums back prints the line and a toast: "The pane is rated for four-four. Sticky's accents crack it. Then
everyone else can hit it." It teaches cracks one fight before the boss needs them. The pane is a `fixture`,
so BAJONKA cannot take the lesson away. She can stack the Floor Unit beside it. Neither group can be walked
around.

**`ch03_ice` THE ICE SCULPTURE (optional).** A bust of Laserstein in the cold pantry, 64 px, HP 560, ARMORED.
It loses 5% of its HP at the end of every round: it is melting, and it cannot do anything about that. Below a
quarter it telegraphs Calve (PHYS 150 on all). 30 XP, $0. It leaves "A puddle with a jawline." *(new)*
BAJONKA serves it.

**`ch03_thought_leader` THE THOUGHT LEADER (optional).** A man in the recycling room, rehearsing. HP 380, tag
`person`. With Sincerity he can be talked to: PITCH, 90.

| State | He says | Fits | Diego says | Misses, and his answers |
|---|---|---|---|---|
| IMAGINE | "Imagine a world." | ASK, 30 | "Which one, man?" | AGREE "I can imagine it." / "You're not the demographic." DOUBT "Sounds expensive." / "It IS." |
| THE ROOM | "I have given this talk four hundred times. To a recycling room." | LISTEN, 30 | "Who was it for, man?" | CHEER UP "Practice makes perfect." / "Does it." FIX "Get a better room." / "This IS the better room." |
| SLIDE TWO | "Nobody has ever let me get to slide two." | STAY, 30 | "Show me slide two, man." | FIX "Shorten slide one." / "Slide one is the VISION." JOKE "Is it a pie chart?" / "...It is a lake." |

All *(new)*. His `leave`: "He shows Diego slide two. It is a picture of a lake. He goes home." 30 XP. He pays
in Green Drinks: two if he is beaten, three if he is talked down. BAJONKA serves him: he is alone. After the
sidequests he is the first thing cut.

**`ch03_small_plates` SMALL PLATES (optional, the jammy fight).** Tray 6. Cube of Beet, Sphere of Radish and
Foam of Pea against Lucky, Phoenix and Diego. Sticky is with the amp. Punk 1. `musicContinue`. BAIL is open and
the tray can be tried again until load-in.
- **The lock.** Everything that makes a sound is gray for everyone: STRUM, NOISE, and every riff with a
  `freq`. "Not here. Not in the turtleneck." *(new)* What is left: TALK, ITEM, TUNE, and the riffs with no
  `freq`. Phoenix can scan, and a scan reads a canapé's state. Diego can hold space. Lucky can banter.
- **BAJONKA** is gray too: "She found the green room. She is keeping it found." *(new)*
- Each canapé has HP it will never lose and a bar, PRETENSION, 60, with two states. Fits are worth 30.

| Canapé | It says | Fits | Diego says |
|---|---|---|---|
| Cube of Beet | "I am a cube. I was not always a cube." | ASK | "What were you before, man?" |
| | "I was a whole beet. There was dirt. I miss the dirt." | RELATE | "Dirt is honest, man. I miss it too." |
| Sphere of Radish | "I have notes on your outfit." | AGREE | "Yeah. It's not mine." |
| | "They took my leaves. Nobody asked about my leaves." | ASK | "What were they like?" |
| Foam of Pea | "I am an idea of a pea." | HOLD SPACE | "That sounds exhausting, man." |
| | "I do not remember being a pea." | REMIND | "You were round. You were green. You had a pod and a whole family in it." |

  All *(new)*. Each state has two misses with answers in the same voice: "They are not MY edges." / "I am a
  SPHERE." / "I am NOT soup." The build writes the other nine to match.
- Their moves: Critique (NOISE 50: "It has notes."), Pairing Note (the target loses 3 AMP), Plating (its own
  bar +10: "It rearranges itself. It is worse now.").
- Each `leave`: "It rolls off the tray. It lands on an edge. It walks." / "It rolls. It was built to." / "It
  is gone. It may have evaporated on purpose." All *(new)*.
- If Diego goes down and nobody can pick him up, BAIL is the way out and the tray is still there.
- Reward: 30 XP, $0, and **one jammy** each for Lucky, Phoenix, Diego and Sticky. The bench earns what the
  stage earns.

**`ch03_dinner_service` BOSS: THE REINFORCED DOME, "Dinner Service".** Lucky, Phoenix, Diego and Sticky.
`noFlee`. Losable. Punk starts at 50. Music `band_eclipse_of_liberation_138`: the band's "Eclipse of
Liberation" re-barred in thirteen (the title is never said). Background `dining_hall`, which cracks as SHIELD
falls. The count-in is CS3-32's last line.

The one rule: **the dome only breaks on thirteen.**

- **The stage bars.** SHIELD 1,200, falling. DONENESS 0%, rising. SHIELD at 0 wins. DONENESS at 100 loses:
  "Dinner is served." *(new)*
- **THE DOME** is the back wall and the first target on the cursor. It is `dampened`, DEF 20, and it never
  acts. Damage to it is damage to SHIELD.
- **Two LASER EMITTERS** (HP 150 each) turn the rotisserie. While either is lit, DONENESS rises 7% at the end
  of the round. With both down it falls 15% once, holds for two rounds, and then they reboot at full HP. Each
  emitter uses Baste (NOISE 70, single).
- **LASERSTEIN** stands behind the table. He cannot be targeted: "He is not on the menu." *(new)* He acts
  last in each round and announces a course, and the next one is always shown on the SETLIST.
  - Round 1, AMUSE-BOUCHE: two canapés join the audience (HP 60, and here they can be hit).
  - Round 3, THE PAIRING: a Sommelier Drone joins, at 200 HP.
  - Round 5, THE TRUFFLE joins (HP 220; it can be talked to, below).
  - Round 7, TURN IT UP: DONENESS +6%.
  - Round 8, SEAR: a telegraph. On his next turn the lasers sweep the stage: NOISE 90 on everyone who is not
    TUNING.
  - From round 9 he alternates TURN IT UP and SEAR, and re-plates two canapés every fourth round.
- **SHANNON** is on the rotisserie and she has notes. Once a round, after Sticky's first action, one band
  member is HECKLED. The first is Sticky, on his first bar, and it is the comic's: `say shannon` "Oh god, it's
  terrible! Where's the melody?! I'm begging you to just play Joni Mitchell!" After that she goes around the
  band, all *(new)*: "Lucky! You are indicating! Stop SHOWING me angry!" / "Phoenix! I can see you thinking!
  Think on your own time!" / "Diego! Lovely! Do less!" / "The robot is upstaging the rotisserie!"
  A heckled member who TUNEs takes the note: HECKLED becomes NOTED, and TUNING is also what Sear cannot hit.
  Text: "Lucky takes the note." *(new)*
- **THE TRUFFLE**: PRETENSION, 100. Talked to zero, it leaves, DONENESS falls 20% and Laserstein loses his
  next course: "Laserstein reads the menu. There is a hole in the menu." *(new)* Beaten, it is only gone.

| State | It says | Fits | Diego says | Misses, and its answers |
|---|---|---|---|---|
| CULTURE | "I was foraged by a pig with a pedigree!" | ADMIRE, 35 | "That's a real journey, man." | DOUBT "Pigs find all kinds of stuff." / "PHILISTINE." CHANGE THE SUBJECT "Have you met rice?" / "I do not ACKNOWLEDGE grains." |
| THE SHAVER | "They are going to SHAVE me. Over HER." | LISTEN, 35 | "That's a lot to carry under a cloche, man." | FIX "Just roll off the tray." / "I do not ROLL." AGREE "She is pretty rough." / "Do NOT agree with me." |
| NOBODY | "Nobody is coming for me, are they." | STAY, 35 | "We came for her, man. We can come for you too." | CHEER UP "The ambassador might call." / "The ambassador is a MOREL." JOKE "More for us." / "Monster." |

  All *(new)*. Its `leave`: "The Truffle lifts its own cloche and goes. It does not look back. It was never
  facing anyone."
- **BAJONKA.** The dome and the emitters are fixtures. Hers is the only cursor that reaches Laserstein, and
  he is served: "Laserstein has been served. The kitchen waits." *(new)* He loses the course or the sweep his
  next turn would have been. The SETLIST shows it struck through, and the schedule does not slip. Once:
  `say shannon` "Finally. A professional." *(new)* A canapé, the drone or the Truffle can be stacked. A
  stacked Truffle is only gone, as a beaten one is.
- **Opening.** Diego and Sticky start COATED: Lucky's burst at the curtain reached them. Toast, round 1:
  "SPLATTER coats a bandmate. A coated bandmate can Sync." Toast, on Sticky's first turn: "The dome is rated
  for four-four. Crack it."
- **Phase lines.** SHIELD at two thirds: `say laserstein` "That glass is rated for artillery." *(new)* /
  `say lucky portrait:lucky_rage` "It's not rated for him." *(new)* SHIELD at one third: the background shows
  the first long crack. `say shannon` "Better! Whatever that is, do it AGAIN!" *(new)*
- **Mercy.** After round 4, if fewer than six accents have landed in the whole fight: `say shannon` "It's
  THREE, THREE, THREE, TWO, TWO! COUNT IT!" *(new)* From then on the count is printed over the lamp as it
  runs and the window widens one step.
- **Win.** SHIELD at 0: a forced action. Lucky's Power Chord, at full size. -> `win`, and the fight's last
  event is CS3-33's shockwave. No sting plays.
- **Loss.** DONENESS at 100, or the band is down. `onLose: gameover`. The retry is the silent checkpoint before
  CS3-32's last line.
- Reward: 95 XP fixed, $0. SPLATTER and the four Syncs stay.
- **Tuning** (level 12, an on-budget guitar, 200 simulated fights a case, NORMAL). A player who lands three
  accents in five and keeps the emitters down about half the time wins in nine to eleven rounds with DONENESS
  between 60 and 75%. A player on every accent wins in about seven, near 40%. A player who never lands more
  than the free accent, never TUNEs and never touches the emitters loses near round 14. With the mercy rule
  that player wins about three times in four. On EASY they win every time. With TIMING: AUTO it plays like the
  second case. A band at level 11 in Chapter 2's gear still wins on three accents in five, in about thirteen
  rounds. None of these cases calls BAJONKA. One call is worth one course, and a band that keeps her for SEAR
  skips a sweep.

**Loss handling.** `onLose: gameover` on every losable fight. Game Over offers TRY AGAIN from the newest of: a save
point, the checkpoint at the stage steps, the checkpoint before the Great Tuber, the dock checkpoint, or the silent
checkpoint before the Dome.

## Party and progression

### Sticky
Drums. He joins in CS3-23 at Lucky's level, which is 12 on the critical path, with one jammy for every level
from 9 unspent: four. He levels with the band from there and he stays for good.

Stats before equipment (HP / AMP / ATK / DEF / SPD / LCK): level 12, 126 / 16 / 27 / 29 / 12 / 11; level 13,
134 / 16 / 28 / 31 / 12 / 11. The rates are PROGRESSION's (HP 8, AMP 0.75, ATK 1.75, DEF 2, SPD and LCK 1 every
third level) and its table is the acceptance test. He has the highest DEF in the band and the smallest AMP
pool. His riffs are cheap on purpose.

| Riff | AMP | Freq | POW | Effect |
|---|---|---|---|---|
| Thirteen-Eight | 3 | NOISE | 40 a hit | A grid action on one target. Each accent that lands is a hit, five at most. |
| Down the Stairs | 4 | PHYS | 40 x 5 | Five hits on random targets. No taps. |
| SCHLUCK | 3 | PHYS | 100 | Single. 50% STUCK. |
| Challah | n/a | n/a | n/a | At any save, if the bag holds no loaf, one appears. A loaf heals everyone 20%. |
| TINKER ★ | n/a | n/a | n/a | Once a chapter, at the first save with Sticky in the band. |

Commands: STRUM (sticks, PHYS), RIFF, NOISE, ITEM, TUNE, BAIL. He is the drummer: the lamp is his, GUITAR SWING
swings on his step one and Lock In reads him. If he is DAZED he loses the turn and keeps the beat. His arms do
not know he is dazed. Equipment: Glued Sticks, locked. RIG and WEAR are empty in this chapter, and the Black
Turtleneck will not go on him: "There was no turtleneck in his size. There was no size." *(new)* He has a
sticker slot like everyone else.

**TINKER**, at the save point in the van after CS3-23: `say narrator` "Sticky takes the Strat. There is a
sound like a fork in a disposal. He gives it back." *(new)* / `say diego portrait:diego_peace` "It's heavier
in a good way, man." *(new)* The Red Strat becomes the tinkered Red Strat: ATK +9, up from +6.
`set flags.ch03_tinkered`. It is a swap of one locked item for another, so nothing new is stored.

**Challah**, at the same save and every later one: `say narrator` "Sticky has baked. Nobody saw an oven."
*(new)* The line is said once. After that the loaf is a toast.

His page in PRACTICE opens with tier 1, six nodes at one jammy each:

| Branch | Node | Cost / effect |
|---|---|---|
| 13/8 | Odd Accent | 4 AMP. POW 130. Half again against shields and DEF buffs. Sets a crack. |
| 13/8 | Lean Into It | Passive. A missed grid tap still does half. |
| ADHESIVE | Don't Hug Him | Passive. An enemy that hits Sticky with PHYS is STUCK. |
| ADHESIVE | Glued Sticks | Passive. Immune to DAZED. |
| WORKSHOP | Croissant | 5 AMP. Revive an ally at 30%. |
| WORKSHOP | Custodial Unit | 4 AMP. Cure every status on one ally. |

He arrives with four jammies, earns a fifth at level 13 and a sixth from SMALL PLATES.

### Diego
- **TALK** (★) from CS3-11. The TALK column opens on his PRACTICE page with two tier 1 nodes at one jammy
  each: **Complex Starch** and **Sincerity** (Battle additions, TALK).
- **NO VISA** does not fire in this chapter. Nothing he fights here is Vanguard law. The Library is neutral
  ground and everything in the mansion is somebody's property.
- His `noSync` trait is lifted in CS3-32.
- The Great Tuber is his fight alone. It is the first time the player controls one member with nobody to
  cover for him, and it is the member with the gentlest kit.
- He keeps his Black Turtleneck. After TINKER the Red Strat reads ATK +9.

### Lucky
- **BAJONKA**, from the first chokepoint in the stacks (Battle additions). Chapter 2 planted it at the dock.
- **SPLATTER** (★, SLIME) at the curtain.
- **THE COLLAR** from CS3-22 to CS3-32. **BRUISED** from the incident to the briefcase.
- **The color, in order.** Pastel. Reverent pink at the doors (`lucky_glow`). Magenta from the foil to the
  verdict (`lucky_rage`). Pale pink at the verdict (`lucky_deflated`). Bruised purple at the boot
  (`lucky_bruised`, new). The steady glow at the clipboard (`lucky_glow`). Pale again at the shuttle. The
  collar, with pink showing only at the neck. The burst at the curtain. Magenta for the Dome. The dialogue
  window's inner rule follows, as it has since Chapter 1.

### Phoenix
- **DRAGGING** while the clock is live, on the field and in the set.
- From the clipboard to the rent, Phoenix's follower sheet is `phoenix_case`: both arms around the briefcase.
  In battle the case is on the stage behind them.
- Phoenix has four tier 1 nodes and will hold more jammies than that before the stinger. They bank the rest.
  Tier 2 opens in Chapter 4 at two each.

### Warner
A guest, as in Chapter 2, until the dock. He is in QUIET, PLEASE, the stacks and the set. After the set he is
asleep in a reading corner: still in the party, not on stage, not following (`party bench warner`). He wakes up
for his shuttle.

### Levels and XP
The party starts at level 10 with 506 XP on the critical path.

| Source | XP | Running total | Level |
|---|---|---|---|
| Start | n/a | 506 | 10 |
| QUIET, PLEASE | 50 | 556 | 10 |
| Three fights in the stacks | 70 | 626 | 11 |
| THE SET | 20 | 646 | 11 |
| The Great Tuber | 85 | 731 | 12 |
| THE SPILL | 40 | 771 | 12 |
| Two fights in the service corridor | 60 | 831 | 12 |
| The Dome | 95 | 926 | 13 |

Scripted 290 and ordinary 130: PROGRESSION's 420 for the chapter. Optional: the Card Catalog 30, the Heirloom
Tomato 20, the Ice Sculpture 30, the Thought Leader 30, SMALL PLATES 30, which is 140 more, about a third.
A full-clear Chapter 2 save (717 XP) that takes everything ends at 1,277: level 15.

The split is arranged so that level 12 arrives on the Great Tuber, with 6 XP to spare. Sticky then joins at 12
with four jammies, and the first thing the player does with him is spend them.

### Jammies and PRACTICE
- Lucky, Phoenix and Diego earn one jammy at each of levels 11, 12 and 13, and one more each from SMALL
  PLATES. Tier 1 is the only open tier. Tier 2 opens in Chapter 4.
- New on the page: Diego's TALK column (two nodes) and Sticky's whole page (six). Eight nodes. Phoenix's SYNTH
  column stays closed.
- **The name.** What the player reads says jammy and jammies everywhere from this chapter on: the PRACTICE
  page, the menu hint, the level-up line, and the toasts that shipped in Chapters 1 and 2. The save field and
  the code keep `chops`.

## Enemies

| id | Enemy | px | HP | ATK | DEF | SPD | Weak / resist | Phoenix's scan |
|---|---|---|---|---|---|---|---|---|
| `silverfish` | Silverfish | 32 | 210 | 19 | 6 | 15 | PHYS / LOW | "My brain thinks it has eaten better books than I have read." |
| `squeaky_cart` | Squeaky Cart | 32 | 290 | 23 | 10 | 7 | LOW / PHYS; `loud` | "My brain thinks one wheel is doing all the talking." |
| `late_fee` | Late Fee | 32 | 340 | 27 | 9 | 11 | HIGH / NOISE | "My brain thinks it is ten cents a day. My brain thinks I know this one personally." |
| `card_catalog` | Card Catalog (optional) | 64 | 520 | 24 | 12 | 4 | NOISE / PHYS | "My brain thinks everything in it is filed under something else." |
| `heirloom_tomato` | Heirloom Tomato (optional) | 32 | 640 | 26 | 8 | 9 | PHYS / n/a; talk | "My brain thinks it has been in that drawer a long time." |
| `reading_room` | Reading Room (the set) | 64 | 360 | 6 | 0 | 8 | NOISE / n/a | "My brain thinks they came here to read." |
| `great_tuber` | THE GREAT TUBER | 48, 64, 96 | none | n/a | n/a | 8 | n/a; talk | Phoenix is not in the room. |
| `floor_unit` | Floor Unit | 32 | 180 | 17 | 10 | 12 | LOW / HIGH | "My brain thinks it has mapped the room. My brain thinks we are on the map now." |
| `sommelier_drone` | Sommelier Drone | 32 | 340 | 18 | 9 | 13 | NOISE / PHYS | "My brain thinks it is about to recommend something." |
| `smart_pane` | Smart Pane | 48 | 420 | 16 | 16 | 5 | n/a; `dampened`, `fixture` | "My brain thinks it is rated for four-four. My brain does not know what that means yet." |
| `ice_sculpture` | The Ice Sculpture (optional) | 64 | 560 | 19 | 15 | 3 | HIGH / PHYS; ARMORED | "My brain thinks it is melting. My brain thinks I am in no position to judge." |
| `thought_leader` | The Thought Leader (optional) | 32 | 380 | 18 | 8 | 12 | LOW / NOISE; talk (`person`) | "My brain thinks he has said 'imagine' nine times." |
| `canape_beet`, `canape_radish`, `canape_pea` | Cube of Beet, Sphere of Radish, Foam of Pea | 32 | 60 | 14 | 0 | 10 | n/a; talk | "My brain thinks it is judging my shoes." |
| `laser_emitter` | Laser Emitter | 32 | 150 | 18 | 10 | 10 | LOW / HIGH; `fixture` | "My brain thinks it is set to medium rare." |
| `truffle` | The Truffle | 32 | 220 | 15 | 6 | 6 | PHYS / NOISE; talk | "My brain thinks it would like to speak to a manager." |
| `the_dome` | THE REINFORCED DOME | wall | SHIELD 2,150 | n/a | 20 | n/a | n/a; `dampened`, `fixture` | "My brain thinks it is the only thing between us and nothing." |

Eighteen entries in `enemies.json`. Laserstein and Shannon are script actors in the Dome, not enemies:
Laserstein's scan line, if Phoenix tries, is "My brain thinks he is not on the menu. My brain thinks that is
the problem." All scan lines are *(new)*. XP and money are paid by the group (`fixedXp`) and are listed under
Battles: an enemy that leaves, is talked down or is knocked off the panel pays the same XP as one that falls.

**The rule: the potatoes are people.** The bible's sidequest rule 5 says no potato enemies, ever, and Chapter
2's spec held that nothing that can be hit is a potato. The Great Tuber is the brief's mid-boss and the one
place in the game where potatoes are on the other side of a fight. The fight agrees with the rule: it has no
HP, hitting it is the mistake, and it is won by treating it as people. `tests/data.test.mjs` names it in a
comment.

**Moves.**
- **Silverfish** (Swarm): Nibble (PHYS 70, and the target loses 2 AMP: "It eats the corner of a chord
  chart."); Skitter (PHYS 60 on all) only while three are alive, and then more often than not.
- **Squeaky Cart** (Brute): Squeak (NOISE 60, single, `"loud": 3`); Run Over (PHYS 120). A Shush dazes it.
- **Late Fee** (Caller): Fine (PHYS 85 and it takes $1; the money comes back when it falls: "It was holding
  it."); Compound (its own ATK up 10% for every round it has been alive); Final Notice (a telegraph, then
  NOISE 130 on the member it locked).
- **The Card Catalog** (static): Cross-Reference (PHYS 110 on two random members); See Also (calls a
  Silverfish, two at most); Misfiled (every fourth round, DAZED).
- **Heirloom Tomato**: Seeds (PHYS 70 on two random members); Heritage (its ATK up for 2 rounds); Bruise (when
  it is hit with PHYS its ATK rises 10%, twice at most: "It bruises. It resents it.").
- **THE READING ROOM**: Page Turn, Shuffle.
- **THE GREAT TUBER**: Spiral, Chatter. Neither is an attack.
- **Floor Unit** (Swarm): Bump (PHYS 70); Follow the Line (PHYS 50 on all) while two or more are alive;
  Return to Dock (alone and below a quarter, it leaves).
- **Sommelier Drone** (Caller): Pour (an ally heals 25%); Pairing (an ally's ATK up for 2 rounds); Notes of
  Oak (NOISE 90, 40% OUT OF TUNE).
- **Smart Pane** (static): Glare (NOISE 80 on all); Opaque (its DEF up for 2 rounds, which is a shield, which
  is what Odd Accent is for).
- **The Ice Sculpture** (static): Cold Shoulder (NOISE 90, 30% TEMPO DOWN); Calve.
- **The Thought Leader**: Keynote (NOISE 80 on all); Pivot (swaps his weakness and his resistance); Circle
  Back (his last move again at half); Ask Me Anything (one member HECKLED).
- **Canapés**: Critique, Pairing Note, Plating.
- **Laser Emitter**: Baste. **The Truffle**: Umami (NOISE 80, 30% OUT OF TUNE); Demand the Ambassador (nothing
  happens: "Nobody comes.").

**BAJONKA's lines.** An enemy record may carry `dog`, `stacked` and `served`. Where it has none, the question
is the comic's "Hey... is that a dog?", and the other two are the defaults under Battle additions. An enemy
with no voice gets the `?` emote. Everything in the table is *(new)*.

| Enemy | The question | Stacked | Served |
|---|---|---|---|
| Silverfish | `?` | the default | "The Silverfish has been served. It eats page one." |
| Squeaky Cart | `?` | "The cart is on its side. All four wheels are quiet." | the default |
| Late Fee | `?` | "The Late Fee has been waived." | the default |
| The Card Catalog | `?` | never | "It files the contract. Under something else." |
| Heirloom Tomato | "Is that a dog? Does it have papers?" | never | "It has papers of its own. It compares them." |
| THE READING ROOM | "(Is that a dog?)" in small type | never | "The Reading Room has been served. It was reading anyway." |
| Floor Unit | `?` | "The Floor Unit is docked. It is not its dock." | the default |
| Sommelier Drone | "Is that a dog? I would pair it with" and the dark | "The Sommelier Drone is corked." | the default |
| The Ice Sculpture | `?` | never | "It reads. It drips on the signature line." |
| The Thought Leader | "Imagine a dog. Wait. Is that a dog?" | never | "He reads page one out loud. To the recycling." |
| The canapés | "Is that a dog? At a tasting?" | "It is stacked. It was a stack already." | never |
| The Truffle | "Is that a DOG? I was foraged by a PIG." | "The Truffle wanted a manager. One came." | never |
| Laserstein | "Is that a dog? Who onboarded a dog?" | never | "Laserstein has been served. The kitchen waits." |

## Items, equipment, shop

Start of chapter, from the seeded save: $4, four Half-Ounces, and Chapter 2's gear.

| Consumable | $ | Effect | Where |
|---|---|---|---|
| Felt Pick | 4 | The user's next riff in this fight lights no letters. | the Library of Things; a carrel (1) |
| Challah | n/a | Heals everyone 20% of max HP. | Sticky, at a save |
| Green Drink | n/a | Restores 10 AMP. TEMPO UP for 2 rounds. "It tastes like a notification." | the gala bar (1), the gift bag (2), the Thought Leader (2 or 3) |
| Zine, Mixtape, Gas Station Coffee, Tupperware, Jumper Cables, Tater Tot Hotdish | 2 / 6 / 4 / 6 / 8 / 15 | as shipped | the Library of Things |

Key items, all descriptions *(new)*:
- **Folding Table**: "Due in 14 days. It is on Warner's card." After the incident: "One leg is bent now. Still
  due. Still on Warner's card." The band leaves with it. Chapter 7 finds it.
- **Contractor Waiver**: "Signed. Nobody read it. Section nine has coordinates. Section 4A is blank."
- **The Briefcase**: "Exactly enough for Phoenix's rent. And then some. Phoenix has it." It is not money. The
  counter never moves and no shop will take it.
- **Little Guy**: "A potato. Somebody wrote on him before the band did. He is buckled in."
- **THE TRUNK FUND**: "A business card. Heavy stock. A gold edge. No name. No number. WE WILL BE IN TOUCH."
- **Rent Receipt**: "PAID. NEXT DUE: 30 DAYS. It is the nicest thing the landlord has ever sent."
- OVERDUE: the tab, **PERSONAL FINANCE FOR THE RECENTLY GRADUATED** ("Due nine years ago. Chapter one is
  highlighted. The rest is not."), and if caught the citation **Library Late Fee** ("3,285 DAYS AT $0.10.
  $328.50. It cannot be paid from here."). SMALL PLATES: the tab. LINER NOTES: `credit_ch01`, `credit_ch02`,
  `credit_ch03`.
- Read from earlier chapters: the number (`damage_number`), the Raw Cosmic Potatoes (taken at the seed cart),
  the Eviction Warning (taken at the rent), the Band Agreement (its description gains the page count).

| Equipment | Slot | Who | Stats | $ | Where |
|---|---|---|---|---|---|
| Dewey Decimator | instrument | Lucky | ATK +11, HIGH. "Shelved at 787.87. It circulates." | 62 | the Library of Things |
| Reference Bass | instrument | Phoenix | ATK +12, LOW. "REFERENCE ONLY. DOES NOT CIRCULATE. It is circulating." | 62 | the Library of Things |
| Overhead Projector | rig | Lucky, Phoenix, Diego | ATK +5. Somebody put a speaker in it. | 58 | the Library of Things |
| Card Catalog Cab | rig | Lucky, Phoenix | AMP +5. The wearer's riffs light one letter fewer on a noise meter. | 54 | the Library of Things |
| Studded Cardigan | wear | Lucky, Phoenix | DEF +5. "She has one. This is not hers. Probably." | 22 | the Library of Things |
| Black Turtleneck | wear | Lucky, Phoenix, Diego | DEF +2. On Lucky it is THE COLLAR. "Mandatory." | n/a | CS3-22, forced |
| SHHHH (sticker) | sticker | any | The wearer's first action in each fight is silent. | n/a | OVERDUE |
| WE ARE ALL SLIME (sticker) | sticker | any | The wearer always counts as COATED. | n/a | Young Adult, if the Great Tuber was never hit |
| Glued Sticks | instrument | Sticky | ATK +5, PHYS; locked. "They are glued on. So is the slot." | n/a | fixed |
| Red Strat, tinkered | instrument | Diego | ATK +9, HIGH; locked. "Red. His. Somebody has been in it." | n/a | TINKER |

Gear shows. The Dewey Decimator and the Reference Bass get battle layers, the cab gets a battle layer for
each of them, and the cardigan gets map and battle layers for both. The Black Turtleneck gets map and battle
layers for Lucky, Phoenix and Diego, with AR glasses: three lenses on Lucky. It is the first gear layer on
Diego's sheets. The two stickers get a line in `tests/data.test.mjs`: too small to see at 16 pixels.

**The Library of Things (`shops.json`, `ch03_things`).** PAGE lends, for a deposit. It sells everything above
marked for it. **It does not buy.** "(Deposits are final.)" The four Half-Ounces cannot be sold in this chapter.
The annex is open in scene 4 and again in scene 13, after the briefcase: `say page` "(We close when the
headliner finishes.)" *(new)* The mansion has no shop.

**Money budget.** $4 at the door. QUIET, PLEASE $7, the three chokepoints $20, and $9 lying on the path (the
pencil machine's coin return, a bookmark in a carrel, the beanbag): about **$40 on the critical path**. The
Card Catalog $12, the Heirloom Tomato $6 if it is beaten, and $8 off the path: about **$66 on a full clear**.
A full clear affords one instrument, as PROGRESSION asks. The critical path affords the cardigan and a few
consumables. Nothing in the mansion pays money, and nothing there sells anything.

**The chapter ends broke.** The briefcase goes to the landlord, with fees, on screen. Then autopay takes the
counter down to $4. Gear and items are untouched. A player who spent at the annex kept what they borrowed. A
player who saved kept four dollars.

## UI and presentation

- **The word.** Ten letters, 8 px each. Gray when dark, white when lit, the tenth red. On the field it sits at
  the top left. In battle it sits under the Punk meter. During the set a paper slip covers it: "SCHEDULED
  PROGRAM." *(new)* While Alibi plays it shows nine lit and holds.
- **The deadline tag goes live.** `deadline { label: "EVICTION", seconds: 1200 }` starts it. The tag reads
  EVICTION: 19:59 and counts. The seconds left are kept in `vars.deadlineLeft`, so a save keeps them. The
  clock runs on the field, in cutscenes and in battle. It holds in the pause menu, in Options, at the save
  prompt and while the tab is hidden. Under two minutes the value is red and ticks. If it reaches 0:00 before
  the incident it blinks there and the phone buzzes once. Nobody looks. In battle the tag sits on the top
  edge of the party window. After the rent it is a label again: RENT DUE: 30 DAYS.
- **The whisper window.** The potatoes speak in a small pale-green box with a jagged edge, in small type, with
  no name plate. When thirteen speak at once the text shakes by one pixel.
- **Slips.** The Librarian's lines are an `insert` with a paper frame and a red stamp.
- **Small type.** PAGE's parentheses, the room's "Woo.", Diego's whisper to the pile and Phoenix's whisper at
  the gala are set one size down. Sticky's lines are set in the word face, with no portrait.
- **Three-digit HP.** The band passes 100 HP in this chapter (Phoenix at level 11). The party window shows HP now
  and not the max, so three digits fit in the 8 px face with room on both sides. A hurt member has a bar under the
  number that says how much is left (`docs/DESIGN.md`, "Battle HUD pixel map").
- **The lamp in thirteen.** Thirteen 3x6 pips in five groups where the four pips were. The first of each
  group is taller. During a grid action it doubles at the centre over a dark band, with the five sounds
  waiting under it in gray. Each one lights when its accent lands.
- **The TALK list** uses the RIFF submenu's window. The enemy's line is printed over the enemy. The list holds
  the three handles and, under a rule, Complex Starch. The message strip shows what Diego would say before the
  player commits. It is a reading game, and the player gets to read.
- **The BAJONKA legend.** `X: BAJONKA` on the top edge of Lucky's command window, in the window's own type on
  a black tab. White when she can be called. Gray when a page is due or the fight locks her, and cancel then
  prints the reason. The key is drawn the way the freefall draws X: SKIP, and a pad shows its own button. It
  is on nobody else's window.
- **MANAGEMENT.** The RIFF submenu's window with one row: BAJONKA, and `1 PAGE` where a riff shows its AMP.
  The message strip: "The lights go out. One of them is gone." *(new)* Her cursor skips nothing. A fixture is
  gray with its reason, and the name plate adds STACK or SERVE.
- **The dark.** The battle's blackout covers the stage, the audience and the HUD. THUD. is white on black, as
  in CS3-28. When the lights come up a stacked enemy is on its side at the back of the audience, in a bow,
  with a tag, and it stays to the end of the fight. A served one has a stack of paper at its feet and a page
  for its status icon. Bajonka is never drawn.
- **Bars.** An enemy's bar sits under its name with a label. The Dome's two stage bars sit on the lip of the
  stage. Cracks are drawn on the target, five at most. The `dining_hall` background cracks in three stages.
- **Words.** SHHHHHHHHH!, SHHHHHHHHHHH! and WHACK fill the screen. A `word` can be drawn over a `blackout`:
  SWOOSH!, R-R-R-RIP! and THUD. are white on black.
- **The TABS page.** A new page on the pause menu, after Items. It joins the menu the first time a tab or a
  credit is held. Left: the tabs, each with the job's name, where it came from and one line. A finished job is
  struck through in red. Right: CREDITS, one line a chapter in order, with a blank where one was not found.
  The page is drawn clipped to the Band Agreement. Chapter 1's NO tab and Chapter 2's VALET are listed from
  their flags.
- **The cards.** CS3-02 has three lines of text. CS3-20 has one.
- **The phone.** Chapter 2's frame. New: a line that counts, the portal's AMOUNT field, and fees that print
  one at a time.
- **In disguise.** Lucky has a `lucky_collar` portrait with three lenses. Phoenix's and Diego's existing
  portraits get a black collar strip over their bottom rows while the turtleneck is on.
- **Lucky's color** follows the list under Party and progression, on the map, in battle and on the dialogue
  window's inner rule.
- **Battle backgrounds** (procedural, in `BattleBackground.js`): `library` (shelves pushed back, reading
  lamps), `stacks` (shelf ends and call numbers going to a point), `young_adult` (two aisles and a display),
  `mansion_service` (white, one gray stripe), `gala` (white, glass, one green), `dining_hall` (the dome and
  the stars, in three crack stages).

### Networking (`NetworkingScene`)
A bespoke scene like `ParkingScene`, launched by `{"scene": "networking"}`. The player is Diego.
- Diego on the left with an appetizer. The Tech-Bro on the right, AR glasses scrolling. Above them a bar:
  ROI, 0 to 100, starting at 20.
- Each exchange: he says a line. Three replies on a list. One is **sincere**: Diego means it. One is
  **jargon**: Diego tries to talk like him. One is "...": Diego keeps eating.
- Sincere raises the bar 18 to 25. He hears it as genius. Jargon lowers it 10: "You sound like my last three
  co-founders." *(new)* Silence raises it 5: "He's holding. I respect a hold." *(new)*
- The honest answer is the winning move, and the player finds that out in two exchanges. It is TALK with the
  sign flipped: the Tuber needed to be heard, and this man needs to hear himself.
- Six prompts, in order, then around again. All *(new)*.

| He says | Sincere | Jargon |
|---|---|---|
| "What's your burn rate?" | "I try not to burn anything, man." | "We're, like, pre-burn." |
| "Who's your target demographic?" | "Potatoes, mostly." | "Tubers in the root space." |
| "What's the moat?" | "I don't think they should have a moat, man. They're lonely enough." | "Proprietary dirt." |
| "How does it scale?" | "One potato at a time. You have to listen to each one." | "Horizontally. Like a field." |
| "What's the exit strategy?" | "Nobody should have to exit, man." | "We exit through the gift shop." |
| "Where is this in five years?" | "In the ground. Happy." | "On every plate in the sector." |

- His answers to sincerity climb: "Wow." / "That's a thesis." / "I'm getting chills. Is that the drink?" /
  "Stop. I need to call my guy." All *(new)*.
- It ends when the bar is full, or after ten exchanges whatever the bar says: `say narrator` "He talks himself
  into it." *(new)* There is no fail state.
- With the Sincerity node owned, the sincere reply carries the small potato.
- It writes `vars.ch03_roi` and whether the bar was filled by play (the gift bag).
- About 90 seconds. Under `?fast=1` it resolves itself in 2 seconds.
- Debug: `__slime.networking = 'sincere' | 'jargon' | 'play'`.

## Audio

New songs, all synthesized, in `src/audio/songs/`:

| id | Where | Notes |
|---|---|---|
| `ch03_dock` | the dock, the first card | a neon hum and a slow two-chord figure; 84 BPM |
| `ch03_library` | the hall and Young Adult before the show | room tone, a clock, page turns for percussion; very quiet; 72 BPM |
| `ch03_stacks` | the stacks, the annex | the library tune on tiptoe: plucked bass and rests; 96 BPM. It loses a voice for every three letters lit (the lead, then the counter-melody, then the footsteps), so a loud player hears the room go quiet around them |
| `ch03_rat_fight` | CS3-07 | one guitar, a tape-deck drum loop with wow and flutter; 190 BPM; twenty seconds |
| `ch03_alibi_set` | the hall, from the eviction on: Alibi's set | drum machines and one osmium note; 120 BPM exactly; no swing, no change in velocity, nothing wrong with it |
| `ch03_great_tuber` | the mid-boss | thirteen detuned voices over a root-vegetable waltz; 3/4, 108 BPM. Seven voices sing while it is small, ten at medium, all thirteen at large |
| `ch03_yachts` | the approach | lounge; a bossa preset from an expensive keyboard; 100 BPM |
| `ch03_sticky_case` | CS3-23 | one bar of thirteen on a snare case, looping; 150 BPM |
| `ch03_service` | the service corridor | the yachts tune through a wall, over a floor unit's hum |
| `ch03_keynote` | the gala, the hall | corporate ambient: a pad, a marimba, a clap that is golf; 110 BPM |
| `battle_138` | ordinary fights with Sticky | the battle theme re-barred in thirteen (3 3 3 2 2); 150 BPM |
| `win_sting_138` | once | the sting, started in four, down the stairs in thirteen, landed |
| `band_eclipse_of_liberation_138` | the Dome | the band's song re-barred in thirteen at 150 BPM |

A map's `music` can be a list of conditions, so a room changes song with the story. The hall plays the library
tune before the show, nothing after the set, and Alibi's set once the eviction is final. Young Adult plays the
library tune until the set and nothing after it.

Used from the repo as they are: `band_red_star_vanguard` (the set, its first appearance in the game),
`band_eclipse_of_liberation` (the source for the Dome's arrangement), `four_dollars` (the ride home),
`unpaid_bills` (the apartment), `battle` (Library fights), `win_sting` (at a third of its volume in the
Library).

New SFX (recipes in `sfx.js`): `stamp`, `shush`, `letter_on`, `squeak`, `page_turn`, `whisper`, `tick`,
`tick_138`, `table_clack`, `stool_scrape`, `tin_clank`, `scribble`, `book_slide`, `dock_clunk`, `schluck`,
`golf_clap`, `slide_click`, `door_whoosh`, `bark_pro`, `door_unlock`, `cloche`, `laser_hum`, `glass_hum`,
`crack_small`, `crack_big`, `gasp`. Twenty-six. BAJONKA adds none: `thud_word` is shipped, and a page turned
by a served enemy is `page_turn`.

**Silence is scored.** The music cuts to nothing on purpose after Rat Fight, before the set, on the set's last
shush, under the WHACK and in the vacuum. `music null` with `cut` stops every voice at once, with no tail. While
Phoenix reads the paper in the briefcase scene the hall's song drops to a third, and it comes back when the
paper is signed.

## Content inventory

### Overworld sprites (16x24 unless noted)
`sticky` (a walk in four directions, `powerup`, `drum`), `alibi` (walk, `note`, `case_down`, and a carry set
with two drum machines; his head shake is three quick turns), `librarian` (seated and stamping, standing on the desk, pointing), `page`,
`npc_reader_a` to `npc_reader_e` (punks, aliens and dropouts with books; three palette variants make eight readers), `npc_student`
(asleep), `warner_stage` (a guitar, a mic, on his knees), `warner_sleep`, `phoenix_case` (`phoenix` with the briefcase held in both arms), `phoenix_drag` (a palette of
`phoenix`, gray-blue, for DRAGGING), `lucky_bruised` (a palette of `lucky`), `collar` and `rip` frames on `lucky`, `stuck` and a hand-truck gait on `diego`,
`collared` frames on `npc_promoter`, `laserstein` (pace, steeple, flourish), `shannon` (stand, sit), `pete`
(a dog first: a corded coat like a mop, a face, a red collar, a tail that wags), `mop_vest` (the same, in a security vest and lanyard,
with a tumbling set), `npc_techbro`, `npc_guest_a` to `npc_guest_c` (turtlenecks, palettes to make ten),
`npc_waiter`, `bajonka_stool`, `bajonka_turtleneck`, and map sprites for the enemies: `silverfish_map`,
`squeaky_cart_map` (the Shelver walks the stacks on it), `late_fee_map`, `card_catalog_map` (32x32), `tomato_map`,
`floor_unit_map`,
`sommelier_map`, `smart_pane_map` (16x32), `ice_sculpture_map` (32x32), `thought_leader_map`. Gear layers:
`black_turtleneck` on `lucky`, `phoenix` and `diego`; `studded_cardigan` on `lucky` and `phoenix`.

### Objects
`obj_tarp` (16x24, with a tick and a lift), `obj_folding_table` (set, folded), `obj_folding_table_side` (on its
side), `obj_potato_pile` (with a `gather` set that ends on one spiral), `obj_potato` (16x16, plain and glowing), `obj_stool`, `obj_cash_box`, `obj_osmium_case` (shut,
open), `obj_drum_machines`, `obj_tape_deck`, `obj_slip` (the paper insert, 96x64), `obj_stamp_arm`,
`obj_seed_cart`, `obj_book_return`, `obj_shuttle` (48x32, door open and shut), `obj_briefcase` (shut, open,
and five steps of glow for the fees), `obj_wardrobe_box`, `obj_hand_truck` (with the amp), `obj_oil_line`,
`obj_serving_cart`, `obj_cloche`, `obj_rotisserie` (32x32, with Shannon: lit, dark, pulled apart),
`obj_truffle_tray`, `obj_glass_table` (64x16, and flipped), `obj_escape_bubble` (three logos), `obj_yacht`
(64x32, three frames of unfolding), `obj_denim_stack` (32x24), `obj_acoustic_guitar`, `obj_armchair`,
`obj_wet_floor_sign`, `obj_business_card` (the insert, 96x64), `obj_sticker_slime`. New frames on shipped
objects: the spiral on `obj_potato_sharpie`, Little Guy buckled into `obj_cup_holder`.

### Battle sprites (32x32 unless noted)
`sticky_battle` (idle with five accent frames, attack, riff, hurt, ko, win), `talk` frames on `diego_battle`,
`splatter` and `rip` frames on `lucky_battle` and each mood sheet, `slump` on `warner_battle`, `fx_coated` (the
overlay), `fx_stacked` (32x16: the bow and the tag, drawn over an enemy on its side), `fx_contract` (16x16: a
stack of paper), `silverfish_b`, `squeaky_cart_b`, `late_fee_b`,
`tomato_b`, `floor_unit_b`, `sommelier_b`, `thought_leader_b`, `canape_beet_b`, `canape_radish_b`,
`canape_pea_b`, `laser_emitter_b` (lit and dark), `truffle_b`, `great_tuber_b` (48), `smart_pane_b` (48, with
cracks), `laserstein_b` (48), `shannon_rotisserie_b` (48, turning, with a wince), `card_catalog_b` (64),
`reading_room_b` (64), `ice_sculpture_b` (64, three stages of melt), `great_tuber_64_b` (64), `great_tuber_96_b`
(96). Alibi watches the set from the back of the hall on the map, with `alibi`'s `note` frames; he has no
battle sheet. Gear layers on the battle sheets: the Dewey Decimator, the Reference Bass, the cab for both, the cardigan
for both, the turtleneck for three.

### Words, portraits, tiles, UI
- Words: `word_shh`, `word_shh_long`, `word_whack`, `word_schluck`, `word_krraaanng`, `word_swoosh`,
  `word_rrrrip`, `word_whoosh`, `word_krrr_crack`, `word_clang`, `word_splat`, `word_bam`, `word_whirr`.
  Thirteen. THUD, CLICK, POP! and CRASH exist.
- Portraits (32x32, added to `portraits.txt`): `lucky_reverent`, `lucky_bruised`, `lucky_collar`, `alibi`,
  `alibi_glasses`, `page`, `laserstein`, `shannon`, `shannon_notes`, `truffle`, `techbro`, `gala_guest`.
  Twelve, and the collar strip. The Librarian, the potatoes, Sticky and the voices behind the door have none.
- Tilesets: `library` (floorboards, the cracked board, creaky boards a shade lighter so a careful player can
  see them, shelves at three heights, shelf ends with call numbers, ladders, carrels, the desk, the pit, the
  stage and riser, reading corners, the community board, the cage, the annex's stacked tables and wall of
  things, the tape rectangle, the beanbag, the display, the book return, the neon sign, dock plating, the
  bench and timetable: about 56 tiles), `mansion` (white floor and wall, the SERVICE stripe, glass, smart
  glass, the wine wall, the staff board, the cold pantry, recycling, the airlock, the round stage, the hors
  d'oeuvres table, the bar, the dome door, curtains on the `over` layer, dome glass and stars in three crack
  states, the long table, the green room, hull and yachts for the approach: about 48 tiles). The van reuses
  `space`. The apartment reuses `interiors`.
- UI atlas: the word's letters (dark, lit, red) and its paper slip, the potato mark, the TALK bar, the two
  stage bars, crack pips, `icon_step_off`, `icon_step_on`, `icon_accent_off`, `icon_accent_on`, `icon_shushed`,
  `icon_dragging`, `icon_bruised`, `icon_coated`, `icon_stuck`, `icon_noted`, `icon_heckled` (it borrowed
  another icon until now), the whisper window, the slip frame and stamp, the TABS page (a tab, a struck tab,
  the clip), the ROI bar, the deadline tag's red state, the BAJONKA legend (white and gray), `icon_reading`.

Every sheet stays inside the shared 32-color palette and 16 colors. Every design is original. Lucky has three
eyes in every new drawing: the bruised sheet, the collar frames, the turtleneck layers and the three new
portraits, and the AR glasses have three lenses. Sticky is a dented tin can with a dome head, yellow eyes and
drumsticks glued to his claws, and he is drawn with a sheen. Shannon's shirt is under her jacket, is not
legible and never shows a face. Bajonka has no battle sprite. Alibi is a mechanic's jumpsuit and thick
glasses and looks like nobody. Laserstein is a chef's coat over a turtleneck and a headset and looks like
nobody. The Soy Boys are not in this chapter.

### Data files
Maps: eleven new files and one edited (`apartment`). Scripts: `ch03_a_dock.json` (CS3-01 to 03),
`ch03_b_stacks.json` (04, 05, OVERDUE, LINER NOTES), `ch03_c_show.json` (06 to 13), `ch03_d_merch.json` (14 to
16b), `ch03_e_briefcase.json` (17 to 20), `ch03_f_van.json` (21 to 23), `ch03_g_service.json` (24, 25, the
SMALL PLATES tab), `ch03_h_gala.json` (26 to 30, SMALL PLATES), `ch03_i_dome.json` (31 to 35),
`ch03_common.json` (`ch03_save`, `ch03_after_fight`). The `ch03_start` stub leaves `ch02_e_dock.json`. NPCs:
`src/data/npcs/ch03.json`. Battle scripts: `src/engine/battle/scripts/ch03.js`. A new scene,
`src/scenes/NetworkingScene.js`. Additions to `characters` (Sticky), `riffs` (his kit, eight nodes, SPLATTER,
four Syncs, WHACK), `enemies` (eighteen, with their lines for BAJONKA), `encounters` (fifteen), `items`,
`equipment`, `shops` and `practice` (Sticky's page and Diego's TALK column).

## Engine extensions required

Each has a fallback so a slice can end green without it. The last column is the half of the build that needs
it first.

| # | Extension | Fallback | Part |
|---|---|---|---|
| E3-1 | **Chapter start.** `ch03_start` becomes scene 1, leaves `ch02_e_dock.json` and sets `state.chapter = 3`. Part two adds Chapter 4's stub entry to `Chapters.js`. | none; required | 1 |
| E3-2 | **Map noise and the Shush.** The `noise` map property and the word on both HUDs. Loudness by action, with `loud` and `silent` on a riff or a move. Noise on the field: running, creaky tiles, an entity with a radius. The Shush in battle and on the field, with the chase after it. `"noise": "stage"` on an encounter. `winSting` on a map, and the small count-in. | none; it is the first pillar | 1 |
| E3-3 | **The live deadline.** `deadline { label, seconds }` and `deadline { runOut }`. They write `vars.deadlineLabel` and `vars.deadlineLeft`, and the tag shows minutes and seconds in place of `vars.deadlineValue` while seconds are left. The tag is drawn in battle too. The clock holds in menus, at the save prompt and while the tab is hidden. | The tag stays a label, as shipped, and scripts change it at fixed beats (cut 14) | 1 |
| E3-4 | **TALK.** The command in BAIL's slot, `talk` records on enemies, handles, the bar, the mercy mark, Complex Starch, Sincerity and the scan hook. | none; the mid-boss needs it | 1 |
| E3-5 | **Bars.** `bar` in place of HP, with each hit handed to the battle script as an event. Two stage bars that a script owns. | The numbers are printed in the message strip. SHIELD is the dome's HP, and DONENESS is a round count in text | 1; the stage bars in 2 |
| E3-6 | **The set's inputs.** A drummer whose hit lands off the lamp, with timed actions judged against the hit. A per-round AMP surcharge. Scripted lost turns. A status no cure reaches. A counter the script feeds (`vars.alibiNotes`). | Text and stat changes only. The lamp stays true and Warner's timed bonus shrinks each round | 1 |
| E3-7 | **Thirteen.** `beatsPerBar: 13` and `accents` on a song, the thirteen-pip lamp, grid actions with `taps`, and the battle song chosen by who is drumming. | Grid actions resolve as rolls, on the four-pip lamp | 2 |
| E3-8 | **`dampened` and cracks.** | A tenth from anyone but Sticky, and full damage from everyone for a round after any accent lands | 2 |
| E3-9 | **SPLATTER and COATED.** `parts` on a Sync record, the coated gate with its gray reason, and a free riff that keeps the turn once a round (Long Leg's rule, shared). | Diego and Sticky are coated for the whole Dome by script, and the Syncs unlock by flag | 2 |
| E3-10 | **Statuses.** SHUSHED, DRAGGING, BRUISED, READING, COATED, STUCK and NOTED. HECKLED gets its own icon. `fieldStatus` sets and lifts one from a script. | Each encounter applies them in `onStart` | 1; COATED, STUCK and NOTED in 2 |
| E3-11 | **Locks.** A command, a branch or a riff grayed by an encounter, a status or a worn item, each with its reason. | `allowCommands`, with one reason for the whole fight | 1; THE COLLAR in 2 |
| E3-12 | **The bench.** `party bench` and `party field`, and `"only"` on an encounter. A benched member earns XP and is not on stage or in the line. | `party remove` and `party add` around the scene, with the XP paid by script | 1 |
| E3-13 | **Forced WEAR.** `give { equip, forced }` locks the slot until a `take` or an unlock, and what was worn goes back on. Gear layers on Diego's sheets. | A sheet swap for the three of them, and THE COLLAR as an encounter lock | 2 |
| E3-14 | **`NetworkingScene`** and the `networking` key for `{"scene"}`. | CS3-27 as a cutscene with one three-way `choice` (cut 12) | 2 |
| E3-15 | **Debug.** `__slime.noise`, `__slime.talk`, `__slime.deadline` and `__slime.bajonka` in part one. `__slime.grid` and `__slime.networking` in part two. | none; tests need them | 1, 2 |
| E3-16 | **Windows.** `window: "whisper"`, an `insert` with the paper slip frame and its stamp, small type, and the word face for Sticky's lines. | A tinted caption window, a plain insert, ordinary type | 1 |
| E3-17 | **Words.** A `word` that fills the screen, and a `word` drawn over a `blackout`, in a cutscene and in a fight. | A word at the shipped size, and narration in the dark | 1 |
| E3-18 | **The TABS page**: tabs and credits, on the pause menu. | They stay key items in the bag | 1 |
| E3-19 | **The sting.** `win_sting_138` once, and the two lines after it. | The ordinary sting, with the lines | 2 |
| E3-20 | **Save-point scripts with a bench.** The contract gag in part one. Challah and TINKER in part two. | A second interactable beside the save point | 1, 2 |
| E3-21 | **Portrait overlay**: the collar strip on Phoenix's and Diego's portraits. | The portraits do not change | 2 |
| E3-22 | **The drill in CS3-23**: a lamp over a dialogue box, with taps that light pips and score nothing. | The box and the loop, with no taps (cut 10) | 2 |
| E3-23 | **The jammy name** in everything the player reads: the PRACTICE page, the menu hint, the level-up line, and the toasts in `ch02_b_road.json` and `EventRunner.js`. The save field and the code keep `chops`. | none; the brief carries it in | 1 |
| E3-24 | **Followers who pick things up** in scene 12: Phoenix or Diego walks to a potato and the count moves. | The count moves by two with a line, and nobody walks | 1 |
| E3-25 | **Item and gear effects.** The Felt Pick (`silentNext`), Challah (everyone heals 20%), the Green Drink, the cab's one letter fewer, and the stickers' `silentFirst` and `alwaysCoated`. | The Felt Pick is cut and the stickers are keepsakes | 1; Challah, the Green Drink and `alwaysCoated` in 2 |
| E3-26 | **Music that follows the room.** A song voice that mutes by a variable (`ch03_stacks` loses one for every three letters lit), and a `music null` that stops every voice at once with no tail. | The tune plays whole (cut 7), and the music ends on a 100 ms fade | 1 |
| E3-27 | **BAJONKA.** The legend and the cancel key on Lucky's command window, and the MANAGEMENT list. `bajonka` in the model: stack and serve, the `fixture` trait, READING, the page count, the log and the charge. The battle's own `blackout` with a `word` over it, and an `emote` over an enemy. The save that initials the new page. | A row under a MANAGEMENT rule at the bottom of Lucky's RIFF list. A cut to black with "THUD." in the message strip. A stacked enemy is only gone | 1; Laserstein on her cursor in 2 |

No save format change. Everything new lives in `flags`, `vars`, the party list, the inventory and fields the
version 2 save already has. A benched member is a flag, and so is a forced piece of WEAR. TINKER swaps one
locked item for another. BAJONKA's charge is a flag, and her page count and her log are a number and a string
under `vars`. A Chapter 2 save made before this work loads and continues, and so does a midpoint save made on
part one's build.

## Tests

- `tests/chapter3.mjs`: an honest playthrough from `tests/fixtures/ch03_start.json` to the stinger. It walks
  every map, fights the ten fights on the critical path with real inputs, reads the Great Tuber's states and
  answers them, taps the grid on the fallback clock and takes nothing optional. It does call BAJONKA once, at
  the first chokepoint, and it initials the new page at the next save point. It checks at the end:
  `state.chapter` 3, `flags.ch3Complete`, level 13, Sticky in the party and Warner out of it, Little Guy, the
  Contractor Waiver, the business card and the Rent Receipt in the inventory, no briefcase, no sack and no
  Eviction Warning, the tag reading RENT DUE: 30 DAYS, money at most 4, `flags.splatter`, the word WHACK,
  `vars.crowdBank` between 140 and 180, Lucky out of the turtleneck and Phoenix and Diego still in theirs,
  Shannon and Pete in the apartment, `vars.bajonkaPages` 1 with no page due, `vars.contractPages` at 3 plus the
  saves plus 1, zero console errors. Part one's pull request ships it as far as the midpoint save, and checks
  there: level 12, the waiver and the briefcase held, Warner gone, the sack gone, Little Guy in the cup holder,
  `flags.ch03_midpoint`, `vars.bajonkaPages` 1, the tag reading EVICTION: FINALIZED.
- `tests/chapter3_wrong.mjs`: every branch.
  *The Library.* A Shush on the field and the chase after it. A fight entered with letters lit and a fight entered
  SHUSHED. A Shush in a fight with a cart in it. The quiet sting and the small count-in. OVERDUE left on the
  board, shelved clean, caught on the field, caught in a fight, and still open at the dock. The three credits in
  any order and the rumor, before the set and after it. The Library of Things refusing to buy. The contract gag,
  once. BAJONKA: no legend in QUIET, PLEASE; the teaching beat, once, with Phoenix up and with Phoenix down; a
  Silverfish stacked in the dark, and the word unlit after it; the legend gray with a page due, and its reason;
  a declined save and a checkpoint, each leaving the page due; the walk back to a save point, the new page read
  once, and a second call; the last one standing served; the Card Catalog served and a Silverfish it called
  stacked; the Tomato served; a call while SHUSHED; the wasted call in the set, and Alibi's note; no legend at
  the Great Tuber. Every exit refused while Alibi stands by his case, and the stacks refused after Rat Fight.
  The Heirloom Tomato fought before TALK, then talked down, then beaten. The set played off the crash, with a
  wipe, with Lucky out of AMP, and Alibi's notes counted to thirteen and no further. The set lighting no
  letters. The clock at 0:00 before the incident, and spun down with time left. The number typed with
  `damage_number` held, and the step skipped without it. The Great Tuber lost on six hits and retried from its
  checkpoint; every miss and its answer; the potato mark after two misses; a Shush inside it; Hold Space, Positive
  Vibration and Raw Potato on it; the sticker for never hitting it, and no sticker otherwise. The stage edge
  refused with potatoes on the floor. Sitting down with twelve and with thirteen. [Slap it] and [Read it] asked
  for and not reachable. The midpoint save loaded cold.
  *The mansion.* TINKER once, and Challah at every save after. The drill skipped and played. The grid with no
  taps, with every tap, and with Lean Into It. THE COLLAR graying SLIME and lifting at the curtain. A pane hit
  before a crack and after one. The Ice Sculpture fought, and outlasted. The Thought Leader gray without
  Sincerity, talked down with it, and beaten. SMALL PLATES refused, taken, bailed, retried, won, left with Diego
  down, and closed at load-in, with the jammy for four. [Say "synergy"] taken and passed over. Networking on
  sincerity, on jargon, on silence to the mercy line, and played by hand. The Dome on the free accent alone, to
  the mercy line; lost to DONENESS and retried from the silent checkpoint; the Truffle talked down, and beaten; a
  heckle tuned into NOTED; Sear tuned through, and eaten; both emitters down and rebooted. Each Sync used, and
  each one gray with its reason. BAJONKA: the pane gray on her cursor and the Floor Unit beside it stacked; the
  Ice Sculpture and the Thought Leader served; gray in SMALL PLATES, with its reason; Laserstein served, with
  the course struck and the schedule unmoved; an emitter gray; the Truffle stacked; Phoenix's line in the green
  room after a call, and no line without one. The sting in thirteen once and "It went back." once. Money already
  under $4 at the rent. The last clipboard declined.
  *Everywhere.* Everything that talks on every map in the states a player finds it in, every map edge, and the
  exits walked both ways. Each section starts from the Chapter 3 start save, or from the midpoint save, with
  the real flags up to the place it needs.
- `tests/battle.test.mjs`: the meter's arithmetic and the three acceptance cases under The SHHH meter, with a
  seeded RNG. The Shush and what it does to both sides. TALK: a fit, a miss, the mercy mark, Complex Starch at
  half HP, Sincerity. The Great Tuber won by reading and lost on six hits. The set cannot be lost and ends at
  the end of round 4. Grid taps, Lean Into It and AUTO. `dampened` and cracks. Each Sync, its parts and its
  COATED gate. Each new status. Each lock and its reason. A benched member's XP, and `"only"`. BAJONKA: a stack,
  and what a fall fires; a serve by size, by `boss` and for the last one standing; a `fixture` and a READING
  target refused, each with its reason; READING costing one turn and never a forced action; the page count, the
  log and the charge; no letters and no Punk; open while SHUSHED; an encounter's lock; no event with her as its
  actor. The Dome's bars, emitters, courses, heckle and mercy, and both endings. The eight tier 1 nodes.
- `tests/data.test.mjs`: picks up the new data without changes. New groups: every `talk` state has one handle
  that fits and two that miss, each with a line, and every record has a `leave`; every Sync's `parts` are riffs
  their owners can learn; every Chapter 3 save point carries `ch03_save`; every `onEnter` retry hook names a
  flag some script sets; no enemy bigger than 32 pixels or marked `boss` carries a `stacked` line; no enemy,
  encounter or battle sheet names a `bajonka*` sprite.
- A text sweep in `tests/data.test.mjs` for the canon rules, like Chapter 2's. No Chapter 3 string contains
  "jar" as a whole word (the networking scene's `jargon` key does not trip it). No string names anyone from
  Lucky's old band. Ryan has no line and his name is not in the chapter. Bajonka has no line, nothing moves her
  with the lights on, and no fight draws her. The only enemy that is a potato is the Great Tuber, and the check
  says why in a comment. The real names in the chapter are three, each only where this spec puts it: Dale Nixon
  on the three records and in the rumor, Joni Mitchell in Shannon's first heckle, and Steve Jobs in Lucky's line
  at the hors d'oeuvres table. None of them is on a sprite, a portrait, an enemy or an asset id. No em-dash.
- `tests/gear.mjs`: the new layers, on the map and in battle, and the first ones on Diego's sheets. Lucky's
  turtleneck layer is checked for three lenses.
- Two new seeded saves, made by the real playthrough and never by hand: `tests/fixtures/ch03_mid.json` from
  the midpoint, and `tests/fixtures/ch04_start.json` from the end.
- The rename changes strings that Chapter 1's and Chapter 2's suites assert on. Those assertions change in
  the same slice as the rename, and nothing else in those suites moves.
- `npm test -- --chapter 3` runs the fast tests, the build, Foundations, the gear check and the two Chapter 3
  suites. The full run stays the gate.

## Build slices

Two pull requests. Each slice ends green, and the slices are the commits.

**Part one: the Library** (scenes 1 to 14).
1. **Engine A.** E3-1 to E3-6, E3-10 to E3-12, E3-16 to E3-18, E3-23, E3-24, E3-26, E3-27 and the part-one
   halves of E3-15, E3-20 and E3-25, on dev maps and dev encounters, with `battle.test` coverage.
2. **Maps and cutscenes.** The van, the dock, the Library, the stacks, the annex and Young Adult. CS3-01 to
   CS3-20, OVERDUE and LINER NOTES, walkable end to end with placeholder fights.
3. **Battles.** Eight encounters: QUIET, PLEASE, the three chokepoints, the Card Catalog, the Heirloom Tomato,
   the set and the Great Tuber, simulated and tuned without BAJONKA, then simulated again with one call. Her
   lines and locks.
4. **Art and music.** The `library` tileset, the Library's sprites, five portraits, four words, six songs,
   the SFX this half uses, the gear layers for what the annex lends, and BAJONKA's four pieces: `fx_stacked`,
   `fx_contract`, the legend and `icon_reading`.
5. **Proof.** Both suites as far as the midpoint save, `ch03_mid.json`, and the ledger rows for what part one
   writes.

**Part two: the mansion** (scenes 15 to 25).
6. **Engine B.** E3-7 to E3-9, E3-13, E3-14, E3-19, E3-21, E3-22 and the part-two halves of E3-5, E3-10,
   E3-11, E3-15, E3-20, E3-25 and E3-27.
7. **Maps and cutscenes.** The approach, the service corridor, the gala, the hall and the dining hall. CS3-21
   to CS3-35 and SMALL PLATES.
8. **Battles.** Seven encounters: THE SPILL, the two chokepoints, the Ice Sculpture, the Thought Leader,
   SMALL PLATES and the Dome. `NetworkingScene`. Simulated and tuned the same way: without BAJONKA, then with
   one call. Her lines and locks, and Laserstein on her cursor.
9. **Art and music.** The `mansion` tileset, Sticky, the mansion's sprites, seven portraits and the collar
   strip, nine words, seven songs, the rest of the SFX, and the turtleneck layers.
10. **Proof.** Both suites to the stinger, `ch04_start.json`, the bible and the roadmap.

## Risks and cuts

**Risks.**
- **Two halves.** Part one has to stand on `main` by itself, and a midpoint save has to walk into part two.
  The resume hook and `ch03_mid.json` exist for that, and part two's suite starts from a save that part one's
  build wrote.
- **A real clock.** Twenty minutes is longer than the scenes it covers take, on purpose: most players reach
  the incident with time left and watch it spin down. A slow player sees 0:00 early and nothing breaks. Both
  are tested. If the ticking reads as pressure to rush, the fallback is scripted ticks.
- **Thirteen in a browser.** Five taps in 2.6 seconds, against audio latency that varies. The first accent is
  free, WIDE and AUTO exist, and the Dome's mercy rule widens the window. If NORMAL feels unfair in play,
  widen the grid's window to 110 ms.
- **Headless audio.** As in Chapter 2, the test browser's audio clock may not run. The grid falls back to the
  frame clock and the tests force the taps. One test runs the judge on real timing with the fallback clock.
- **The set has to feel bad and not broken.** Every degradation prints its reason the first time it bites, and
  the lamp visibly shows Warner off it. A player should blame the band, which is the point, and never the
  game.
- **TALK is a reading game.** A player who does not read can still win: the misses answer with the hint, the
  potato mark appears after two, and EASY marks the handle from the start.
- **One member alone.** The Great Tuber is the first fight with one body on stage. It reads no ATK and no
  level, so it cannot be out-leveled or under-leveled. It is tuned on its bar alone.
- **A 96 pixel enemy.** At full size the Great Tuber overlaps the stage on purpose. Diego has to stay
  readable in front of it.
- **The meter as a chore.** If counting letters stops being fun in the stacks, running drops to one letter
  for every six tiles, and the end of a round puts out three.
- **Scope.** This chapter adds more systems than Chapters 1 and 2 together: the meter, TALK, bars, the grid,
  cracks, SPLATTER, a live clock, a bench, BAJONKA, a second bespoke scene. The two pull requests and the cut
  list are the answer.
- **Earlier chapters.** The rename touches strings that Chapter 1's and Chapter 2's suites assert on. The
  apartment gains two entities. Every earlier suite must stay green, and both old saves must still load.
- **Length.** The estimate is 99 minutes. If a first playthrough of part one runs past 65 minutes, or part
  two past 55, cut in the order below.
- **A free removal.** BAJONKA takes an enemy out of a fight for no AMP. Her rules are the answer: one call
  between two saves, never the last enemy standing, and paper in place of a stack for anything big or marked
  `boss`. If she still flattens the stacks in play, the first lever is one call for each half of the chapter.
- **A seventh command.** The legend and the cancel key are new to the command window, and a player can miss
  both. The first window that has the legend stops and says so, and the legend stays on Lucky's window from
  then on. If the key reads badly in play, the fallback is a row in Lucky's RIFF list.

**Cuts, in order.** The sidequests first, as the bible's rule says, then the optional fights, then the trim.
0. OVERDUE. The SHHHH sticker moves to a shelf in the annex.
1. SMALL PLATES. Its jammy goes to the Great Tuber.
2. The LINER NOTES shelf. The bible gives every credit a second spot one chapter later.
3. The Thought Leader.
4. The Ice Sculpture.
5. The Card Catalog.
6. The Heirloom Tomato.
7. The Felt Pick, the cab's letter perk, the stacks tune losing voices, and each enemy's own lines for
   BAJONKA. The comic's question, the emote and the default lines stay.
8. `vars.alibiNotes`. Alibi still writes. Nothing counts it.
9. The stamp arm at the seed cart. Diego leaves the sack and a toast says the rest.
10. The tap-along drill in CS3-23.
11. The [Say "synergy"] choice.
12. Networking becomes a cutscene with one choice.
13. The service corridor shrinks to THE SPILL and the pane.
14. The live clock becomes scripted ticks.

**Never cut:** "SHHHHHHHHH!" and "Woo."; the three charges and the set going wrong the way he said; TALK and the
Great Tuber's one rule; the WHACK and the boot; [Sign it], with [Slap it] gray; Warner leaving on time; Little
Guy in the cup holder; Sticky, SCHLUCK and thirteen; THE TRUNK FUND; the Denim Boys in the dark; "Just turn the
lasers on, Jeff."; the dome that only breaks on thirteen; the mop in the vest; Pete; the question, the lights
going out and THUD in the dark; "Bajonka's eyes narrow."; thirty days and four dollars.

## Calls made in this spec

Each is a decision the brief or the progression doc left open. The first four are Lucky's. Lucky can overturn
any of the rest.

**Decided by Lucky.**
1. **Shannon's heckle keeps Joni Mitchell.** The line is the comic's, and it is said once, in the Dome. A real
   musician's name can be said, and it never goes with a picture of them: that is the rule as Lucky amended it
   (`CLAUDE.md`, and the bible's decision 37). Shannon's shirt is the bible's. It is under her jacket, it
   cannot be read and it never shows a face.
2. **Lucky's line at the hors d'oeuvres table is the comic's, whole**: "Come on, Steve Jobs, Bajonka found the
   green room." It is what Lucky calls Diego in a black turtleneck, once. He is not a musician, so this name
   is Lucky's exception, and nobody by that name appears.
3. **The Great Tuber is Diego's fight alone.** The brief does not say who is on stage. Diego ran to the merch
   by himself, and the fight is about the one member who would listen.
4. **The BAJONKA command is built here.** Chapter 2 planted it at the dock. That it is built is Lucky's (the
   bible's decision 38). How it works is calls 48 to 55.

**Story and staging.**
5. **The tarp ticks from the first frame.** Lucky bought Sticky alone, the day after Warner said "until", and
   paid with the guitar pick and the drink ticket from Zerkel Pit. The comic says only "the pawn shop".
6. **Thirteen potatoes.** Warner signs twelve. The thirteenth is the one from Chapter 2's cup holder, and
   somebody wrote on it before the band did. It is Little Guy. When the potatoes say "He used a permanent
   marker", he is Warner.
7. **The Librarian has one word.** Everything else she says is a stamped slip.
8. **The table is on Warner's card**, and the band leaves with it. Chapter 7 can find it in the debris.
9. **Rat Fight is Warner and a tape deck tonight.**
10. **Alibi cracks a floorboard** when he sets the case down, and it creaks for the rest of the chapter. He
    also takes notes.
11. **The phone says $2,112**, as the shipped Chapter 2 notice does, and not the comic's 800 credits. The
    clock is a real twenty minutes.
12. **The number.** The brief has Lucky type 312 into the rent portal. The shipped number is the player's own
    best swing, so Lucky types that, and only if the player pocketed one. Lucky keeps it either way.
13. **[Slap it] is on the clipboard, gray, with its reason.** [Read it] is still gray. The Promoter leaves
    section 4A open.
14. **Warner does not finish the sentence.** The bible keeps what Duluth is saying for Chapter 8.
15. **The sack goes to the seed library** and is stamped ACCESSIONED. The band ends the chapter with no merch.
16. **A second title card and a midpoint save.** Lucky says "Pick one." and the game does both.
17. **The wardrobe came with the briefcase.** Bajonka has a turtleneck. Lucky's glasses have three lenses.
18. **No parking scene at the mansion.** The van is told where to go.
19. **Sticky waits with the amp** while the band is on the gala floor, and nothing is fought there.
20. **[Say "synergy"] is optional.** Lucky claims it at the curtain either way.
21. **Bajonka leaves during a slide change, and the Denim Boys happen in the dark**, with the comic's words
    over black. The comic gives her "a single, professional bark". Here it is a sound in the dark and the only
    sound she makes in the chapter.
22. **"They are going to cook him" stays.** The band learns who it is at the curtain.
23. **"From Wisconsin" is Planet Wisconsin**, and one of the Synergy Triad was at Palmer's.
24. **The vacuum.** Escape bubbles, Sticky pulling the rotisserie apart, and the van's side door arriving in a
    blackout.
25. **Pete is the dog under the cart.** The dog in the vest is a second one, his brother, and the staff board lists two:
    MOP CLASS.
26. **The fees.** $211, $300, $89 and $40, so the landlord takes $2,752. Autopay then leaves $4. RENT DUE: 30
    DAYS is a label and not a clock.

**Systems.**
27. **The grid is a riff, not every turn.** The brief says Sticky's turns arrive on a grid. Here Thirteen-Eight
    and Math Rock are grid actions and the rest of his kit is ordinary. Every fight he is in is in thirteen
    anyway: the lamp, the crash and the song.
28. **The sting goes back.** `win_sting_138` plays once, as the bible's running gag has it. Lucky still counts
    four.
29. **The accents' five sounds are the comic's**: CLANG, SPLAT, BAM, WHIRR, CRASH!
30. **TALK takes BAIL's slot** in Diego's window, and it runs on handles. The player picks what Diego does and
    Diego supplies the words.
31. **The set's four rules** are Alibi's three charges and Warner's double shift. Alibi's notes are counted.
32. **Six potatoes for the player and six for the band.** The thirteenth is optional.
33. **THE COLLAR closes SLIME**, and SPLATTER arrives when it comes off.
34. **DAMPENED and cracks.** The brief says odd accents crack the dome. Here Sticky opens it and the band goes
    in through the crack.
35. **Shannon's notes can be taken.** A heckled member who TUNEs is NOTED.
36. **The Truffle can be talked off the menu.**
37. **Bars, stage bars and locked commands are built here**, a chapter before the roadmap first lists them.
    Both bosses need them.
38. **Chokepoint fights cannot be walked around.** Care buys a quiet start and not a skip. The level curve
    stands on them.
39. **The Library of Things does not buy.**
40. **SMALL PLATES pays the bench too.**
41. **The contract gag fires at a save point**, on the third save of the chapter. The brief has it on
    inspecting the agreement, which most players never do.
42. **Three credits on one shelf.** Chapters 1 and 2 shipped before LINER NOTES existed, so their credits are
    catch-up copies here. A small pull request of its own could put them back in their chapters.
43. **Red Star Vanguard at the Library and Eclipse of Liberation at the Dome.** Both songs are in the repo and
    neither has been played yet. Neither title is said.
44. **A copy of the van map**, so that Chapter 2's map and its tests are not touched.
45. **The Sync AMP costs are new.** PROGRESSION gives the effects and not the costs.
46. **XP split.** 50, 70, 20 and 85 in the Library and 40, 60 and 95 in the mansion, so that level 12 lands on
    the Great Tuber and Sticky arrives with four jammies to spend.
47. **New names:** PAGE, the Library of Things, QUIET, PLEASE, THE READING ROOM, THE SPILL, the Dewey Decimator,
    the Reference Bass, the Card Catalog Cab, the Studded Cardigan, the Felt Pick, the Green Drink, and
    Laserstein's courses.
48. **BAJONKA is a legend on the cancel key**, and not a seventh slot. The command window has six slots, and
    her name does not fit a column. Cancel did nothing at the top of the window.
49. **One call a page.** The rider says a page a use. Here the page has to be initialed at a save point before
    she comes again, and that is what keeps her from being every turn.
50. **She stacks what is her size and serves the rest.** The rider says one non-boss enemy is gone and a boss
    reads. Here a 32 pixel enemy is stacked, and anything bigger, anything marked `boss` and the last enemy
    standing get paper. She never ends a fight.
51. **The building is not a target.** A `fixture` is gray on her cursor, so the pane still teaches cracks and
    the dome still breaks only on thirteen.
52. **She is silent.** She lights no letters, SHUSHED does not close her, and she adds no Punk.
53. **Two fights go without her, and one wastes her.** QUIET, PLEASE does not draw the legend. SMALL PLATES
    locks her. The set lets her in and it does not help. The Great Tuber has no Lucky on stage.
54. **Laserstein can be served.** Hers is the only cursor that reaches him. He loses a course or a sweep, and
    the schedule does not slip.
55. **The question is the comic's, and nobody sees her.** An enemy with a voice asks it in its own words or
    the comic's, and one with no voice gets the emote. The dark is the battle's own blackout. Bajonka has no
    battle sprite. In CS3-29 Phoenix has one more line if she has ever been called.

## Defaults used

- The bible's sidequest open question 3: sidequests are flyers and the log is TABS. This chapter builds the
  page.
- The rider's proposals for the BAJONKA command (`docs/chapters/CH10_BRIEF.md`) are used as written: the
  question, the dark and THUD, cordwood, a contract for a boss, and a page a use. The limits on top of them
  are this spec's (calls 49 to 51).
- `docs/PROGRESSION.md` has no open questions. Its proposals for Sticky's kit, the four Syncs' effects and the
  two stickers are used as written.
- No other open question in the bible touches this chapter. Question 7, Diego's postcards, reads Little Guy,
  and this chapter plants him whichever way that goes.

## Bible and roadmap changes the build makes

Lucky's four decisions are in `CLAUDE.md` and the bible already: the real-names rule, decisions 37 and 38,
and open question 11. The build's two pull requests carry the rest, so the bible does not lag the game.

- **Roadmap, the systems table.** A bar in place of HP and locked commands move to "first needed: Ch 3". The
  grid's row says it is a riff. A new row for the BAJONKA command. Chapter 3's status, one half at a time.
- **Roadmap, the ledger.** The rows under What Chapter 4 reads. The row for `flags.bajonkaSummon` stops
  saying "planted, not built".
- **Bible, sidequest rule 5.** One line beside it: the Great Tuber is the one place potatoes are across a
  fight, and it is won by treating them as people.
- **`docs/PROGRESSION.md`.** Bajonka's row: the command is live from Chapter 3, one call a page.
- **`docs/chapters/CH03_BRIEF.md`.** The contract gag's trigger, the number in the rent portal, the grid's
  wording and the BAJONKA command, to match what was built.

## What Chapter 4 reads

Rows for the roadmap's carry-over ledger, added when the chapter is built.

| State | Written | Read |
|---|---|---|
| Sticky in the party, with his jammies and nodes | CS3-23 | every chapter; Ch 4: the grid against a 4/4 band |
| `flags.warnerLeft` | CS3-19 | every later apartment scene; Ch 8: Duluth |
| Little Guy (key item), `flags.littleGuy`, `flags.littleGuyFound` | CS3-16b, CS3-20 | the cup holder to the end; Ch 11: he goes with Diego |
| Contractor Waiver (key item), `flags.ch03_signedBlind` | CS3-18 | Ch 7: Lucky reads every page, and section 4A |
| THE TRUNK FUND (key item) | CS3-27 | Ch 11 and Ch 12: Trunk. A seed; nothing reads it before then |
| `flags.shannonRescued`; Shannon and Pete in the apartment | CS3-33, CS3-35 | Ch 4 opens there; Shannon is an NPC through Ch 8 |
| `flags.ch03_mopSeen` | CS3-33 | Ch 5: Pete's brother |
| `flags.rentPaid`, Rent Receipt (key item), `vars.deadlineLabel` RENT DUE, `vars.deadlineValue` 30 DAYS | CS3-34 | Ch 4: EVICTION IN 24 HOURS |
| `flags.talkUnlocked`, Diego's TALK nodes | CS3-11 | Ch 4: "Which greats?"; Ch 8: COMMUNE; gone in Ch 11 |
| `flags.splatter` and the four Syncs | CS3-32 | every chapter |
| The word WHACK | CS3-15 | every chapter |
| The grid, `flags.gridTaught` | THE SPILL | Ch 4, Ch 10, Ch 11, Ch 12 |
| `flags.sting138Once`, `flags.stingWentBack` | THE SPILL and the win after it | Ch 10: thirteen for good |
| `vars.alibiNotes` (0 to 13) | the set | Ch 4: his ledger; Ch 10 |
| `vars.crowdBank` (140 to 180 after this chapter) | the set | Ch 12 |
| Folding Table (key item) | CS3-05 | Ch 7: the debris. It is still on Warner's card |
| OVERDUE: `flags.ch03_overdueDone`, `flags.ch03_overdueCaught`, the Library Late Fee (key item, if caught) | the stacks | PAST DUE |
| `credit_ch01`, `credit_ch02`, `credit_ch03` (key items, optional) | the local-music shelf | LINER NOTES; Ch 12 |
| The SHHHH and WE ARE ALL SLIME stickers (optional) | OVERDUE; Young Adult | every chapter |
| The Black Turtleneck, on Phoenix and Diego | CS3-22 | until the player changes it, or the collision takes what is not worn |
| The Red Strat at ATK +9, `flags.ch03_tinkered` | TINKER | every chapter; TINKER comes back once a chapter |
| What the annex lent | the Library of Things | every chapter until the collision takes what is not worn |
| `flags.ch03_thickSeen`, `vars.contractPages` | a save point | Ch 7: READ; Ch 10: the rider |
| `flags.ch03_boardCracked` | CS3-08 | Ch 11, if the band comes back this way |
| `flags.ch03_saidSynergy`, `flags.ch03_tuberFlawless`, `flags.ch03_tomatoTalked`, `vars.ch03_roi`, `vars.ch03_shushes` | along the way | optional lines later |
| `flags.ch03_smallPlatesDone`, the tabs held | SMALL PLATES; the boards | the TABS page |
| The number (`damage_number`), still held | Ch 2 | Ch 12 |
| The jammy name on screen | E3-23 | every chapter |
| `flags.bajonkaSummon`, `flags.bajonkaTaught`, `flags.bajonkaUsed` | Ch 2; the stacks; the first call | the legend on Lucky's window, every chapter; Ch 9: the beam grays it; Ch 10: the rider |
| `vars.bajonkaPages`, `vars.bajonkaLog`, `flags.bajonkaPageDue`, `flags.bajonkaPageSeen` | every call; every save point | every save point; Ch 7: READ; Ch 10: the rider |
