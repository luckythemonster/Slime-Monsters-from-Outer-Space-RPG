# Chapter 9 Design: Planet California

The build document for Chapter 9, the third chapter of Disc 2. It is written from `docs/chapters/CH09_BRIEF.md`, the
bible and `docs/PROGRESSION.md`, in the shape of `docs/DESIGN.md` and `docs/chapters/CH08_DESIGN.md`. Where this
document and `docs/ARCHITECTURE.md` disagree, ARCHITECTURE wins on how it is wired and this document wins on what the
chapter is. Everything the chapter needs that the engine does not have is listed once, under **Engine extensions
required**, with a fallback.

Target: two hours. Estimated 85 minutes on the critical path and 119 with everything optional. It is built in two pull
requests, split at the four bolts.

The comics have no pages for this chapter. Lines tagged *(brief)* are the brief's and go in as written. Lines tagged
*(new)* can be improved. NEXT hints, choice labels, item text, notices, enemy lines and system text are new whether or
not they carry the tag.

## Pillars

1. **He covers the screen while he talks.** Dad does not hit the band. He explains things, on top of the thing you need
   to read.
2. **Arguing feeds him.** The game puts a good comeback at the top of Lucky's menu and it is always the wrong button.
3. **Nobody back there was waiting.** The padlock gets a whole room, no fight and no joke.
4. **She was already here.** The one who comes is the one who sat down next to them. Nobody sees her do any of it.
5. **She clears the shot. Lucky takes it.** The player's thumb does the last thing in the chapter.

## Scene-by-scene flow

Cutscene ids (CS9-nn) are script ids under `src/data/scripts/ch09_*.json`. Battle ids are keys in
`src/data/encounters.json` and `src/engine/battle/scripts/ch09.js`. Minutes are for a first-time reader.

| # | Scene | Toon | Map | Cutscenes and battles | min |
|---|---|---|---|---|---|
| 1 | The third newsreel | 0 | black and white cards | CS9-01 `ch09_start` | 2 |
| 2 | A mall that ate a mall | 1 | `ch09_boulevard` | CS9-02 `ch09_arrive`; save | 6 |
| 3 | The concourse | 2 | `ch09_mall` | **`ch09_concourse`**, **`ch09_escalator`**; CS9-03 `ch09_protected`; the glass | 13 (+4) |
| 4 | The basement circuit, optional | 2 | `ch09_basement`, `ch09_house` | CS9-04 to CS9-06; **`ch09_four_headliners`** | (+28) |
| 5 | UNIT 3 | 1 | `ch09_units` | CS9-07 `ch09_unit3` | 5 |
| 6 | Four bolts | 1 | `ch09_boulevard` | CS9-08 `ch09_bolts`. End of part one | 3 |
| 7 | The ribbon cutting | 2 | `ch09_lobby` | CS9-09 `ch09_lobby_gig`; **`ch09_ribbon`**; CS9-10 `ch09_arrest`; save | 13 |
| 8 | The thirty-seventh floor | 2 | `ch09_floor37` | **`ch09_turnstiles`**, **`ch09_open_plan`** | 9 |
| 9 | **Boss** | 1 | `ch09_office` | CS9-11 `ch09_coward`; **`ch09_dad`** | 12 |
| 10 | You knew | 1 | `ch09_office` | CS9-12 `ch09_clipping`; CS9-13 `ch09_expense_it` | 6 |
| 11 | The roof | 1 to 4 | `ch09_roof`, `ch09_console` | CS9-14 `ch09_beam`; CS9-15 `ch09_gig_tonight`; CS9-16 `ch09_count` | 9 |
| 12 | They're fine | 1 | `ch09_boulevard`, `ch08_shoulder` | CS9-17 `ch09_walk`; CS9-18 `ch09_lyric`; CS9-19 `ch09_stinger` | 7 (+2) |

Six encounters on the critical path, three optional.

**Flag spine.** Gating lives only in entity and exit conditions, so `__slime.warp` and `setFlag` can jump a test to any
scene.

```
ch08 -nextChapter-> ch09_start: state.chapter = 9, ch9Started, vars.ch09SaveBase, party heal
ch09_boulevard ch09_arrive -> save -> the mall doors
ch09_mall      ch09_concourse -> ch09_escalator -> ch09_protected (the ceremony is tonight) -> the south doors
ch09_units     ch09_unit3
ch09_boulevard ch09_bolts (the frame is empty) -> the Tower doors open
ch09_lobby     ch09_lobbyGig -> ch09_ribbon -> ch09_arrest -> save -> the elevator
ch09_floor37   ch09_turnstiles -> ch09_open_plan -> Dad's door
ch09_office    ch09_coward (COWARD, SIR) -> ch09_dad -> ch09_clipping (the clipping, kept) -> ch09_expenseIt (badge, visa)
ch09_roof      ch09_beam -> ch09_flyer -> ch09_shot (COUNT IN)
ch09_boulevard ch09_walk -> ch08_shoulder ch09_lyric -> ch09_stinger -> ch9Complete -> ch10_start
Side flags (never gate the spine): cleared_<id>, ch09_house1..3, ch09_kool.<mood>, metKoolThing, credit_ch09, vars.ch09_demo,
ch09_underBillboard, ch09_neighbor, ch09_bird, cop9, mike7.
```

## Maps

All maps use the ARCHITECTURE section 4 format. Coordinates are left to the build and the playthrough test reads them
from the data. Every map has `"encounters": { "rate": 0, "pool": [] }`.

| id | Name | W x H | Tileset | Exits | Save |
|---|---|---|---|---|---|
| `ch09_boulevard` | The boulevard | 48x28 | new `california` | Kurt, W; the mall, N; three basements, S; the units, SE; the Tower, E | Kurt's foot |
| `ch09_mall` | The concourse | 40x26 | the same | S to the boulevard; the food court, W | no |
| `ch09_basement` | A basement | 18x14 | `interiors` | the stairs | no |
| `ch09_house` | Her house, and its basement | 28x24 | `interiors` | the front door | no |
| `ch09_units` | The storage units | 26x14 | `california` | W to the boulevard | no |
| `ch09_newsroom` | An office, for the third newsreel | 16x14 | `california` | none. The film only | no |
| `ch09_lobby` | The Vanguard Lifestyle Tower | 28x20 | new `tower` | S to the boulevard; the elevator, N, behind the ribbon | the lost and found |
| `ch09_floor37` | The thirty-seventh floor | 30x20 | `tower` | the elevator, S; Dad's door, N | the water cooler |
| `ch09_office` | Dad's office | 20x14 | `tower` | S; the stairs to the roof | no |
| `ch09_roof` | The roof | 26x16 | `tower`, `space` sky | none until the shot | no |
| `ch09_console` | The beam console | 16x14 | `tower` | none. Cutscenes only | no |

- **`ch09_boulevard`** is one long street with no weather. Everything on it is a store, and everything in the stores is
  the same store. Eight billboards stand over it in frames. The planet is bloated and cannot afford anything: every
  third window says EVERYTHING MUST STAY. *(new)*
- **LUCKY: COME HOME** is the first billboard past Kurt, and the biggest. It is on the route both ways.
- **WORK IS LOVE** is the billboard nearest the units. It is there on the way to UNIT 3 and gone on the way back.
- **`ch09_units`** is a row of eleven roller doors. Ten are the same gray as they have been for years.
- **`ch08_shoulder`** gains one object at the end: the billboard, docked, with its face to the sky. It stays
  until Diego takes the keys in Chapter 11.

## The lower level

The first mall, under the new one. It is optional. Two ways in: the stairs on the boulevard, mid street, and the down escalator in
the concourse. Both are open from the landing to the shot on the roof. After that a gate is across them.

| id | Name | W x H | Tileset | Exits | Save |
|---|---|---|---|---|---|
| `ch09_under` | The lower level | 56x34 | new `undermall` | the stairs, NW; the escalator, N; SECOND HAND, LOST LUGGAGE, TILT; Level P9, SE | no |
| `ch09_hand` | SECOND HAND | 13x12 | `undermall` | S | no |
| `ch09_luggage` | LOST LUGGAGE | 13x12 | `undermall` | S | no |
| `ch09_arcade` | TILT | 20x13 | `undermall` | S | no |
| `ch09_garage` | Level P9 | 36x24 | `undermall` | W to the dock | no |
| `ch09_school` | NIGHT SCHOOL | 20x13 | `undermall` | S | no |

- **The food street** is the top row: FOUR STOOLS, a STORE that is not open yet, TILT, SLEEP, RETURNS, a machine that sells air,
  and at the far end a shut storefront with a light on: NIGHT SCHOOL.
- **The plaza** is the middle. A hole in the lid lets the daylight down onto a dry fountain. The directory stands beside it.
- **The dock** is the bottom: the front of the line, the scale, and the way to P9.
- **The street and the concourse** have shoppers until the bolts. After the bolts there is nobody on either, as before.
- The map's NEXT line says how to get back to the chapter. It never names a sidequest. Every sidequest gives its own directions, in
  what people say and on its tab, so none of them needs the handbook.

**Counters.**

| Shop | Sells | Buys |
|---|---|---|
| FOUR STOOLS | noodles $7, coffee, hotdish | no |
| DUMPLINGS, after GRAND OPENING | a bag of dumplings $18, noodles, tupperware | no |
| ROUND FRUIT | round fruit $4, water | no |
| THE PLATFORM, the Candidate's cart | The Platform $3 (a dessert, heals 40) | no |
| AIR | canned air $6, espresso | no |
| SECOND HAND | used Disc 1 gear, the AS IS sticker $24, small things | at half |
| LOST LUGGAGE | the Unclaimed Blazer $38, used wear, small things | no |
| RETURNS | a lint strip | nearly anything, at 70% |
| the scale | | SCRAP, $9 for ten |
| SLEEP | an hour in a capsule, $5 or 5 SCRAP. Everybody is full | |

**Tabs.**

| Tab | From | Steps | Flags | Pays |
|---|---|---|---|---|
| GRAND OPENING | the cook, or the kiosk in front of the STORE | stand in the way; `ch09_grand_opening` (two Floor Models and a Loyalty Kiosk, 80 XP, 6 SCRAP). The band can walk away from it | `cleared_ch09_grand_opening` | $30, everybody fed, the dumpling counter, CROWD +2 |
| THE LINE | anybody in it | walk to the front, then a `shortset` | `ch09_lineFront`, `ch09_lineDone` | END OF LINE, CROWD +6 |
| LOST PARENTS | the desk | SLEEP; the line; P9; back to the desk | `ch09_lp1` to `ch09_lp3`, `ch09_lpDone` | FOUND, CROWD +2 |
| NIGHT SCHOOL | Anna Joy, in the school | four classes, in any order: spelling, natural history, chemistry, recess; back to her | `ch09_ns_spell`, `ch09_ns_adapt`, `ch09_ns_drop`, `ch09_ns_bag`, `ch09_nsDone` | each class pays (below); the Diploma, CROWD +4 |
| YOU ARE HERE | the directory | four dots: TILT, P9, the man in the bag costume, LOST LUGGAGE; back to the map | `vars.ch09_dots`, `ch09_dirDone` | the directory goes to SECOND HAND, the dock, P9 and the Tower's doors; CROWD +2 |

**Things to find.**

- One plastic flower, $1. The man in the pipe will take it, and so will the fountain. There is one.
- One adult in a long coat.
- TILT has two working cabinets. They are two games the band has already played. They put the save back as they found it.
- Beginner's Corner. The pamphlets were PRINTED ON 37.
- The man in the bag costume is on his break.

**NIGHT SCHOOL.** A shop that shut, at the east end of the food street. IT IS ALWAYS, says the sign. Inside is one classroom with a
desk from every school and a chalk circle on the floor. Anna Joy runs it. She is a punk rock witch, her coven is the faculty, and
they meet at Gilman's. The name is hers and it is Lucky's exception (`CLAUDE.md`, "No real people"). Every class pays something the
band keeps, and none of them pays money.

| Class | Teacher | Where | What you do | Pays |
|---|---|---|---|---|
| Spelling | Anna Joy | the school | spell the word, a letter at a time. The board has the first two. A wrong letter costs nothing | the NOISE Word **HEX** |
| Natural history | a man in a blazer whose words do not fit the box. His back row sings "Ahhh." | the school | sit through it | the **ADAPT** sticker |
| Chemistry | the doctor, on the fourth stool, with his own bottle | FOUR STOOLS | one drop. All three of Lucky's eyes water | the **One Drop** |
| Recess | the man in the bag costume | by the air machines | the little class first: a kid in the school asks three questions, and any answer passes. The bag hands over its red dot before anything else | the **Recess Pass** |

- The one student wants a coffee so that he can go home. FOUR STOOLS sells it. He leaves, and his desk gives up the **ALL** sticker.
- HEX, ADAPT, the One Drop and the Recess Pass are in `docs/PROGRESSION.md`.

**Who is down there.** The people of the lower level are original stand-ins. Each has a nod in plain words. No tag, sign or line
says a real name, and nothing on screen says who anybody stands for. Two names are written as given: Anna Joy, and Johnny Bob.

| Who | Where | The nod |
|---|---|---|
| The Candidate | a dessert cart, food street | running for mayor of the basement. Everybody upstairs wears a clown suit. There's always room |
| A kid with a marker | the dock, by a door | draws a blue circle on a wrist. You can only get one from somebody who has one. The door: WHAT WE DO IN HERE IS SECRET |
| WRECKED CORDS | the charger cart | "No effects. Cords only." He is a big deal down here. Don't say the other word |
| A guy, and another guy | RETURNS | one is returning a day, and it is green. One is returning butter, and it is rancid. Same last name. Not brothers |
| Somebody | the plaza | an ivy, one hour of light, a whole operation |
| John Doe, and X | TILT | a first date they broke up in the middle of. The name tag came with the shirt. A big black sun |
| Ray | the dock | he works the east bay. It echoes |
| The bag | by the air machines | "Under here? Violence." He teaches recess |
| A woman with a camera | the plaza | documenting the decline of Western civilization, in three parts |
| Leaving | Level P9 | he loves living in the city. He is the one at the back of THE LINE who yells, and stays |
| Johnny Bob | the fountain | people walk a slow circle around it, and the jerks in it are his. He sang on the first one, left, and got great. Dale Nixon played bass. He never met him |
| the pillars | Level P9 | four black bars in tape; KEEP THEM SEPARATED |
| the desk kid | LOST PARENTS | everybody down here is somebody's offspring |

- A lap of the fountain with Johnny Bob's circle is CROWD +1, once.
- A seven-inch on the shelf at SECOND HAND: VOCALS: JOHNNY BOB. BASS: DALE NIXON. It is not for sale, and it is not a LINER NOTES credit.
- The band photo is still the beam operator's. The woman with the camera is filming something else.

## The way through

Every NEXT line names one step. It says which way to walk. When it wants a key, it names the key and says it works right
there. The arrow is on that step, not on the end of the route. When a step is done, the line changes before the player
can walk the wrong way.

| When | The line | Arrow on |
|---|---|---|
| landed | Walk right to the clipboard. Press Z to save. | the save point |
| saved | Walk up into the big glass doors, mid street. | the mall doors |
| in the mall | Walk up the middle of the mall. | the first fight |
| first fight won | Walk up to the escalator. | the escalator |
| second fight won | Walk up to the big screen. Press Z to watch. | the screen |
| screen seen | Walk down, back out the glass doors. | the mall doors |
| on the boulevard, UNIT 3 not seen | Walk right and down, to the gray roller doors. | the units' gate |
| at the units | Walk right to UNIT 3. Press Z at the door. | the door |
| after UNIT 3 | Walk left, back out the gate. | the gate |
| after the bolts | Walk up the street to the Tower's front doors. | the Tower doors |
| in the lobby | Walk up and left, to the little stage. Press Z. | the stage |
| after the arrest | Walk up into the elevator. | the elevator |
| on the 37th floor | Walk up to the turnstiles. | the turnstiles |
| past them | Walk up, between the desks. | the second fight |
| past the desks | Walk up to the beige door. Press Z to knock. | the door |
| after the badge | Walk right, up the stairs to the roof. | the stairs |
| on the roof | Walk right, up to the edge. | the mark |
| after the shot | Walk left, to Kurt. | Kurt's foot |

- Every line fits two rows of 30 columns with NEXT: in front of it.
- The basements never appear in NEXT, because they are optional. A flyer on a pole by the save point says where they
  are, and the SIDEQUESTS tab says which way to walk.
- Prompts inside a fight or a scene follow the same rule. They are listed where they happen: the slap, the roof, the
  count.

## Cutscenes

Numbered steps are script commands in order. `say` lines name their speaker.

### CS9-01 `ch09_start`, the newsreel (chapter entry) Toon 0

1. `card`: THE VANGUARD REEL. NUMBER THREE.
2. Card: PLANET CALIFORNIA: STILL OPEN. Footage: the boulevard, with nobody on it. `say lucky` "Open for what?" *(new)*
3. Card: LOCAL EXECUTIVE NAMED FATHER OF THE YEAR BY LOCAL EXECUTIVE. Footage: an empty desk, a beige sleeve. Lucky says
   nothing. `say phoenix` "My brain thinks it was close." *(new)*
4. Card: IN SPORTS. The film runs out in the same place.
5. Chapter card: CHAPTER 9. PLANET CALIFORNIA.

### CS9-02 `ch09_arrive` Toon 1

1. Kurt comes down over the boulevard and sits. He is taller than the mall. Four car alarms go off. He plays one note
   and they stop.
2. The band climbs down. Bajonka climbs down.
3. The camera goes up LUCKY: COME HOME. It takes a while. The picture on it is a school photo from before the slime had
   finished choosing a shape. Three eyes, all shut. *(new)*
4. Nobody jokes about it. `say diego` "That's a big sign, man." *(new)* Lucky is already walking.
5. `say phoenix` "My brain thinks this planet is a mall that ate a mall." *(brief)* `say diego` "The vibes here are
   laminated." *(brief)*
6. Free roam.

### CS9-03 `ch09_protected` Toon 2

1. The big screen at the top of the escalator. Laserstein in his chef's coat, very comfortable, holding a card with his
   name on it.
2. `say laserstein` "I am under arrest. It has a pool." *(new)*
3. `say dad`, voice: "Tonight, in the Tower lobby, Jeffrey Laserstein becomes our first Protected Partner. There will be a
   ribbon." *(new)*
4. `say lucky` "He's buying protection from my dad." `say phoenix` "My brain thinks your dad sells it." *(new)*
5. `say diego` "Who's playing the lobby?" *(new)* Nobody is playing the lobby. Lucky smiles for the first time on this
   planet. `say lucky` "We are." *(new)*
6. `set ch09_protected`. `say lucky` "I want to see something first." *(new)* They do not say what.

### CS9-04 `ch09_house1`, SHOES OFF, optional Toon 2

1. A basement door with a pile of shoes. The sign: SHOES OFF. The kid at the door looks at Lucky's feet for a while.
   `say house_kid` "Those come off?" `say lucky` "They come in a bucket." *(new)*
2. A short set: the crash cymbal's timing from Chapter 2, three presses. Sticky plays in socks, so there is no kick drum
   and no pulse on the floor. The beat is the crowd's heads. On screen: "Press Z when the heads dip."
3. After. `say lucky` "There was a band here before us. From here. Years ago." `say house_kid` "There's a band here before
   everybody." *(new)*
   The amp by the kit says DO NOT. After the set it can be asked about: "Do not what?" "It was like that when we got it." [Do] /
   [Do not]. Do: "Okay. Carry it up quiet. My mom's asleep." *(new)* It is `do_not_amp`, a RIG piece (`ch09_doNotTaken`). The
   other basements have one too, and it is only looked at.
4. Crowd +4.

### CS9-05 `ch09_house2`, DONE BY TEN, optional Toon 2

1. The sign: DONE BY TEN. It is 9:58. A man with a watch. `say mike7` "Mike. The seventh. You've got two minutes." *(new)*
2. Three presses, at twice the speed. The clock on the wall runs. On screen: "Press Z on each flash."
3. The band finishes at 9:59. Mike looks at the watch. `say mike7` "You could do another." They do. It is eleven seconds
   long. *(new)*
4. `say lucky` "You remember who used to play here?" `say mike7` "I remember who ran over." *(new)*
5. Crowd +6. `mike7`.

### CS9-06 `ch09_house3`, THE LANDLORD IS UPSTAIRS, optional Toon 2 to 3

This is the brief's quest, FOUR HEADLINERS. Its lines are the brief's, in the brief's order. This is how it is staged.

1. The third door. One flyer on it, four bands, all in the top slot. One of them is SLIME MONSTERS. The rule: THE LANDLORD
   IS UPSTAIRS. The house is dark. `set metKoolThing` on the first of her.
2. She is in four rooms, one of her in each. The boots and the bass are the same. On screen, once, at the foot of the
   stairs: "She is in four rooms. Walk into a room and press Z to talk to her."
3. Each of her gets Lucky's complaint about the others. All four: "Yeah. She does that." *(brief)*
4. Each promise is settled by one plain choice. No answer is wrong and none can be missed.

| Room | Mood | What she promised | What settles it *(new)* |
|---|---|---|---|
| the front room | COOL | that nobody would have to go on first | [We'll go on first] |
| the kitchen, by candle | SUNNY | everybody the headline slot | [Then everybody's headlining. It's one band.] |
| the office, upstairs | BUSINESS | four contracts, all signed, all the same night | Lucky reads one, for once. All four say THE BAND. [That's us. All four.] |
| the back porch | SCREAM | the neighbors that it would be a quiet one | [Tell them it will be] or [Tell them it won't]. The truth takes a quarter off THE PORCH at the start of the fight |

5. After the second of her, a door shuts upstairs and a different one opens. Phoenix works it out: "My brain thinks
   you're a thing." / "A cool one." / "My brain thinks you might be a pixie." / "Two of me were." *(brief)*
6. The cardboard box in BUSINESS's room, JAW on the side, is an object with the brief's three lines.
7. The bass, and the song: the brief's two exchanges. The first is in COOL's room. The second is in BUSINESS's.
8. The basement. All four sign one setlist. "Okay. Which one of you is the pretender?" *(brief)* Four hands.
   **`ch09_four_headliners`**.
9. After. BUSINESS counts out eleven dollars. `money +11`. `say business` "On time." Nobody in the band has seen this
   before. Diego holds one up to the candle. *(new)*
10. The flyer goes in the LINER NOTES: BASS: DALE NIXON, in her handwriting. `say phoenix` "Who'd you make the checks out
    to?" *(new)* "Cash." *(brief)*
11. The two lines about the marriage are on SUNNY and COOL, after the set, for a player who goes back and asks.

### CS9-07 `ch09_unit3` Toon 1

No music, no fight, no enemy on this map, no joke, no choice.

1. The row of doors. Lucky walks ahead of the band without being asked. The band stops at the gate. The dog does not.
2. UNIT 3 has a new padlock. The sign is laminated. `insert` UNIT 3. NOW LEASING. *(brief)*
3. The player presses Z at the door. Lucky crouches. `insert` the gap under the door: somebody else's boxes. KITCHEN.
   KITCHEN. MISC. *(new)*
4. Lucky stands up. They stand there a beat too long. Four seconds, with only the lights buzzing. The player has no
   control and nothing on the screen says why.
5. Bajonka walks over and sits down next to them.
6. Two more seconds. `set ch09_unit3`. Control comes back. She walks beside Lucky, not behind, until the gate.
7. Lucky has no line. A press on the door afterward says only: UNIT 3. NOW LEASING.

### CS9-08 `ch09_bolts` Toon 1

1. The band meets them at the gate. Nobody asks.
2. `blackout`, one second. The planet's lights dip, the way they have twice already on the boulevard. In the dark: a
   ratchet, four times, a good way off.
3. Lights. The frame over the street has nothing in it. Four bolts on the pavement.
4. `say phoenix` "My brain thinks somebody stole a billboard." *(brief)*
5. Everybody looks at the frame. Bajonka is lying on the pavement, chewing something. It clinks. Nobody looks at the
   dog. *(new)*
6. `set ch09_bolts`. The Tower's sign comes on. End of part one.

### CS9-09 `ch09_lobby_gig` Toon 2

1. The lobby. A ribbon, a podium, forty shareholders in folding chairs, a little stage with a potted plant on it. Speakers
   are playing hold music.
2. Lucky moves the plant. Sticky sits down behind the podium, which is about the right height.
3. `{"setlist": "ch09_ribbon"}`. Three songs.
4. Dad is a voice from the ceiling. `say dad` "We have a vendor." *(new)*
5. Laserstein is at the ribbon with a novelty check the size of a door. `say laserstein` "I asked for a harpist." *(new)*
6. Lucky plugs into the podium. Feedback. The lights go down for one bar, and when they come up the band is on. Bajonka's
   place by the amp is empty. The game does not point at it. **`ch09_ribbon`**.

### CS9-10 `ch09_arrest` Toon 2

1. The check is in two pieces. A shareholder picks up the half with the number on it. `say shareholder` "This is drawn on a
   yacht." *(new)*
2. Forty folding chairs turn toward the ceiling. The speaker clicks on and nobody says anything for a second.
3. `say dad` "Jeffrey Laserstein is under arrest." `say laserstein` "I'm already under arrest." `say dad` "This is the other
   kind." *(new)*
4. `say phoenix` "My brain thinks he took the quotation marks off." *(new)*
5. Two guards. `say laserstein`, going, to Lucky: "You'd have been delicious." *(new)* MAXIMUM SECURITY is stenciled on the
   door of the van.
6. `say dad`, voice: "Lucky. My office. Thirty-seven. Bring your numbers." *(new)*
7. `sfx ringing`. The save point is the lost and found. The clipboard is hanging there. The dog is not. `say diego` "Where's
   Jonka?" `say lucky` "She does this." *(new)*

### CS9-11 `ch09_coward` Toon 1

1. The office is beige. The carpet, the walls, the window. Dad is beige in front of it and takes a second to find.
2. He is four feet away. He leans down and uses the intercom. `say dad` "Send them in." They are in. *(new)*
3. His first balloon comes up. It is the tutorial box: same frame, same font.
4. `say lucky` "You wrote the tutorials." `say dad` "Somebody had to onboard you." *(brief)*
5. `say dad` "Phoenix. You were on such a good track. Sit up." Phoenix, still gray, sits up straight. *(new)*
6. A rest. `say phoenix` "My brain thinks you're a coward, sir." *(brief)*
7. Dad's pen stops. Lucky turns all the way around to look at Phoenix. `learn coward_sir`.
8. `say dad` "Let's get into your numbers." **`ch09_dad`**. *(new)*

### CS9-12 `ch09_clipping` Toon 1

1. The noise is over. Every pane of the window is cracked and still in its frame. Dad is behind the desk with two fingers
   on his forehead.
2. The clipping is on the carpet where it fell. The player walks Lucky to it. On screen: "Walk to the paper. Press Z right
   there to pick it up."
3. `insert`: *"I quit because they suck." — R., former drummer.* *(brief)*
4. Lucky, magenta, to Phoenix: `say lucky` "You knew." `say phoenix` "My brain thinks I was protecting the set."
   *(brief)*
5. Nobody says his name. Diego looks at the carpet. Sticky puts one stick down very quietly.
6. Lucky folds the clipping and puts it in their pocket. `item clipping`. They do not say it is all right.

### CS9-13 `ch09_expense_it` Toon 1

1. `say dad` "I'm proud of you, in a demographic sense." He slides a badge across the desk. `say dad` "Expense it."
   *(brief)* `item vanguard_badge`.
2. The assistant has been in the doorway for all of it. They stamp Diego's visa without looking up. THUNK, one word, and it
   stays on the page. `learn stamped`. `say diego` "That's it, man?" `say assistant` "That's it." *(new)*
3. The assistant hands Lucky an envelope. PER DIEM: $5. *(new)* `money +5`.
4. Out of the window, a shadow crosses the whole boulevard. Dad does not look at it. He looks at his watch.
5. The stairs are open.

### CS9-14 `ch09_beam` Toon 1 to 2

1. The roof. It is the ship from the first screen of the game, and it is coming down.
2. The beam. Lucky goes up on their toes and stays there. The others cannot get within two tiles.
3. The field command window opens: RIFF, STRUM, ITEM, NOISE, BAJONKA, RUN. The tip: "Press Z to try one." Each press tries
   the row under the cursor and that row goes gray. After three presses the rest go by themselves.
4. `say lucky` "RIFF. STRUM. ITEM." *(brief)* One word as each goes.
5. BAJONKA goes. Nobody reads that one out. *(new)*
6. RUN goes. `say lucky` "They took RUN." `say phoenix` "My brain thinks we've never had RUN." *(brief)*
7. Dad, on the roof's intercom, not to them: "Yes. They're on the roof. Bill it to retention." *(brief)*
8. `say phoenix` "My brain thinks this is the part where we get re-podded." *(brief)*
9. The window goes out. For two seconds there is no interface on the screen at all.

### CS9-15 `ch09_gig_tonight` Toon 2 to 4

1. Behind the roof, one billboard on the boulevard flickers. Then the next. Then all of them, to the horizon: one crumpled
   flyer. GIG TONIGHT: THE ROOF. NO GUITAR SOLO NECESSARY. *(brief)*
2. An engine. It is not a good one. WORK IS LOVE rises past the edge of the roof with its bolts missing and something
   strapped to the back of it. Nobody is visibly driving.
3. Cut: `ch09_console`. The operator, eating lunch. A Shiba-mix is sitting politely on the keyboard. `say operator` "Hey... is
   that a dog?" *(brief)* She looks at the sandwich.
4. `blackout`. Cut: the hull. THUD, the biggest word in the game so far. The beam stutters.
5. The window comes back. The rows light up from the bottom. RUN does not. It is gone, and there is no gap where it was.

### CS9-16 `ch09_count` Toon 4

1. Lucky's feet are on the roof. The guitar is in their hands. The hubcap is turning.
2. The tip, and nothing else on the screen: "Press Z on FOUR."
3. `say lucky` "One, two, three, four!" *(brief)* Each number lands on the beat as an object, bigger than the last.
4. **The player takes the shot.** On the four, inside 90 ms, 180 on the wide setting, always on AUTO. The click track and
   the second tell both work on it.
5. Missed: nothing is lost. The beam sags and rises. Lucky counts again, and the tip adds which way the miss went: "Too
   early." or "Too late." On the third count any press after three will do.
6. The first full chord on the hubcap guitar. It goes up the beam the wrong way. The beam breaks, the ship leans, and
   something the size of a car engine falls out of it and lands on the deck of the billboard.
7. Everything on Toon 4 for one bar. Then quiet, and wind.
8. The billboard pulls alongside. Bajonka is in the driver's seat with the keys in her mouth. Sneeze. *(brief)*
9. Lucky looks at her for a long time. They do not ask. `learn count_in`. `music`: Kurt's riff, from the street, and
   it starts with Lucky's count.

### CS9-17 `ch09_walk` Toon 1

1. The billboard sets down on the boulevard, a little crooked. The player walks to Kurt. It is twenty tiles, and
   LUCKY: COME HOME is at the end of it.
2. **With the tab** (`no_tab`): there is a line under it in Sharpie. THEY'RE AT THE GIG. THEY'RE FINE. *(brief)* Phoenix is
   capping a Sharpie. Nobody says anything. `set ch09_underBillboard`.
3. **Without the tab** the billboard reads as it did.

### CS9-18 `ch09_lyric` Toon 1

1. Kurt's shoulder, night. The couch. Lucky sits at one end and Phoenix at the other, with the dog between them.
2. The notebook. `{"lyric": 9}`: Lucky's three lines, verbatim, and the player picks one.
   - "get fucked"
   - "get fucked up"
   - "I'll leave you behind."
3. Phoenix can see the page from there. Phoenix looks at Kurt's neck.

### CS9-19 `ch09_stinger` Toon 1 to 0

1. The billboard comes up beside Kurt and docks against his shoulder. SPROING, once.
2. The band photo. From above, through glass: LUNCH BREAK, by A BEAM OPERATOR. *(new)* Bajonka is looking at the
   sandwich.
3. The mail: Issue 9. No page is missing. Phoenix hands it over first.
4. Morning. A page comes down on Lucky's amp. `insert`: INVOICE. BEAM EXTRACTION. 1 @ $5. *(brief)*
5. `moneyTick`, on screen, from $5 to $0. The ledger gets its first line in her column.
6. `say phoenix` "My brain thinks that's a fair rate." *(brief)* Lucky does not answer Phoenix. They initial it.
7. The deck of the billboard is empty in the morning. Whatever fell out of the ship is under it, held on with four bolts.
   Bajonka is asleep on top. Nobody mentions it.
8. `set ch9Complete`. `save`. `nextChapter`.

## Battles

The tables were modeled on the shipped battle engine with 200 seeded runs a row. The gear is the Chapter 8 full-clear
save's, with no pedals and no skill nodes past the given ones. "Cost" is the share of the band's whole HP that is gone at
the end of a win.

### Ordinary fights

| id | Enemies | Where | XP | SCRAP |
|---|---|---|---|---|
| `ch09_concourse` | Floor Model, The Sample, Floor Model | the mall | 80 | 6 |
| `ch09_escalator` | Loyalty Kiosk, The Sample, Loyalty Kiosk | the mall | 80 | 6 |
| `ch09_turnstiles` | Turnstile, Loyalty Kiosk, Turnstile | floor 37 | 85 | 6 |
| `ch09_open_plan` | Standing Desk, Turnstile, Standing Desk | floor 37 | 85 | 6 |
| `ch09_food_court` (optional) | Loyalty Kiosk, Floor Model | the mall | 60 | 6 |

| Fight | STRUM only, NORMAL | Best riffs, NORMAL | STRUM only, HARD | Best riffs, HARD |
|---|---|---|---|---|
| `ch09_concourse` (L25) | 100% won, 2.8 rounds, cost 25% | 100%, 2.6, 16% | 99%, 3.3, 36% | 100%, 3.1, 20% |
| `ch09_escalator` (L25) | 100%, 2.6, 29% | 100%, 2.5, 18% | 100%, 3.2, 42% | 100%, 3.1, 23% |
| `ch09_turnstiles` (L26) | 100%, 2.9, 18% | 100%, 2.3, 8% | 100%, 3.4, 28% | 100%, 2.8, 13% |
| `ch09_open_plan` (L26) | 100%, 2.8, 28% | 100%, 2.4, 13% | 100%, 3.3, 41% | 100%, 2.9, 21% |
| `ch09_food_court` (L25) | 100%, 2.1, 11% | 100%, 2.0, 4% | 100%, 2.4, 18% | 100%, 2.0, 8% |

Diego is HIDING at the start of both fights on floor 37. It is Vanguard law, and it is the last time. The model leaves
that out.

### `ch09_ribbon` THE RIBBON CUTTING (a crowd fight)

HOLD MUSIC (620 HP, Please Hold, everyone), CEREMONIAL SCISSORS (900, Snip; every third round Grand Opening, everyone),
THE BIG CHECK (700, Three To Five Business Days). L25. 240 XP, 6 SCRAP, no money. A setlist of three songs.

- **The crowd** starts at 0 and is forty people who own shares. A bandmate's hit on the beat makes one of them stand up.
- **THE BIG CHECK** can be won around, but the fight ends when it is torn, whoever is left. It is weak to NOISE.
- **BAJONKA** is gray from here to the roof: "She was right here." *(new)*

| Player | EASY | NORMAL | HARD |
|---|---|---|---|
| STRUM only | 100% won, 2.5 rounds, cost 18% | 100%, 3.2, 40% | 96%, 4.0, 60% |
| best riffs | 100%, 2.2, 11% | 100%, 3.0, 20% | 100%, 4.0, 25% |

The table beats all three. The songs are not in it. Tearing the check early is shorter.

### `ch09_dad` BOSS: DAD, "QUARTERLY PERFORMANCE REVIEW" (Toon 1)

4000 HP, ATK 58, DEF 24. L27. 525 XP. `boss`, `actsLast`. Nobody covers him, and TALK is gray: "He's still talking."
*(new)*

**He never takes a swing.** At the end of the round he talks. Two balloons a round while he is above half, three below
it, one after another.

**A balloon.**

| Time | What the player sees |
|---|---|
| 0 | A small beige box on the thing it is going to cover. He starts the sentence |
| to 1,400 ms | It grows as the words come out. It really does cover what is under it |
| the breath | He stops mid-sentence. The edge flashes yellow and there is a small intake of air. **This is the window**: 600 ms, or 1,200 on the wide setting. AUTO always slaps |
| after | He finishes the sentence. It lands |

- **The tip**, on screen until the first good slap: "When the edge flashes, press Z to slap it."
- **Slapped:** the box tears off and the rest of the sentence with it. No damage. Punk +4.
- **Early:** the arm goes through and takes half a second to come back. One early press can still be saved. Mashing
  cannot. The first time: "He hasn't got to the point yet." *(new)*
- **Landed:** full damage, NOISE, POW 120, to whoever's row it is on. **It stays there** to the end of the next round,
  over their HP and AMP. Lucky goes one step toward beige.
- The click track and the second tell both work on the breath.
- **It hides numbers. It never locks one.** Every command still works with a balloon on it. If a covered bandmate is under
  a quarter of their HP, their sprite kneels, so nobody goes down as a surprise. TIMING on wide or AUTO also makes a
  landed balloon see-through.

**Beige.** Five steps, 0 to 4, drawn on Lucky: the magenta drains out from the feet up. Each step takes a tenth off what
Lucky hits for. At 4, Lucky's next turn is not the player's. `say lucky` "I agree." *(new)* The turn is gone and beige
drops to 2.

**Party support pushes it back.** Any riff or item a bandmate uses on Lucky takes two steps off, and peels a balloon off
Lucky's row. TUNE peels the balloon off your own. Diego says it in round 2 if nobody has tried it: "They're going beige,
man. Say something nice." *(new)*

**ARGUE.** It sits at the top of Lucky's command list, free, and the comeback is in the strip above it. The cursor starts on STRUM. Every one of them is a
good line. Dad heals a tenth of his HP. The first time, the row's description changes to: "He likes it. He heals." After
the third time Phoenix says: "My brain thinks he's enjoying this." *(new)* The row stays. It never stops being
tempting.

| The row *(new)* | Dad *(new)* |
|---|---|
| "I don't work here." | "Nobody works here, Lucky. We're a family." |
| "You weren't at a single show." | "I have the minutes." |
| "I'm not a demographic." | "That's a very strong demographic." |
| "They remember us in Duluth." | "Duluth is under review." |
| "Stop talking." | "Noted." |

**What he says.** The first is always WORK IS LOVE, on Lucky's HP. Then he reads the save, in this order, skipping what
does not apply, and never
the same one twice until he runs out.

| From | The balloon |
|---|---|
| fixed | "WORK IS LOVE." *(brief)* |
| `vars.breakups` | "You have disbanded {n} times this fiscal year." *(brief)* At 1: "You have disbanded once this fiscal year." At 0: "You have never disbanded. That's a failure to iterate." *(new)* |
| `vars.stats.cuesMissed` | "{n} missed cues." *(brief)* At 0: "No missed cues. Nobody likes that." *(new)* |
| `favoriteRiff` | "You have played {riff} {n} times. That is not a repertoire." *(brief)* |
| `ledgerTotals` | "Gross: ${earned}. Net: $0. I could not have planned it better." *(brief)* |
| `vars.stats.copsSpotted`, 1 or more | "You have made eye contact with {n} of our officers." *(new)* |
| `vars.stats.brainThinks` | "Phoenix has thought {n} times. We pay for zero." *(new)* On Phoenix's row |
| fixed | "Sticky. I don't have a file on you. That's worse." *(new)* On Sticky's row |
| fixed | "Diego. Is that a visa or a coaster?" *(new)* On Diego's row |
| no counters | "Your records are incomplete. Typical." *(brief)* In place of every counter line |

Once, the first time Lucky's row is covered: "I can't see my health." / "Your health is a benefit, Lucky. You can see it at
open enrollment." *(brief)*

**The clipping.** The first round he is under two fifths, one balloon is not beige. It is newsprint. *"I quit because they
suck." — R., former drummer.* "Retention pulled it from a zine in Duluth. Even your drummer agrees with me." *(brief)*

- It covers Phoenix's row first. It takes half the usual time to grow, with the same window at the end.
- Slapped or landed, it falls. It drops to the carpet at the bottom of the stage and it is there for the rest of the
  fight. Nobody steps on it.
- After it, for one round, Lucky's color goes straight to magenta. Lucky hits 25% harder and takes 25% more.
- He cannot be beaten before it has come. His last point of HP waits for it.

**COWARD, SIR** makes his next balloon go to Phoenix and does half. It also grows at half speed.

**The finisher.** At 0 HP the command list is one row, the brief's line: "I want to make the loudest, most obnoxious noise
possible until this whole empire gets a migraine." Pressing it is the whole fight's one loud thing. Every balloon still on
the screen shakes loose. The word it makes stays on the office wall. The migraine arrives.

| Player, L27, won | EASY | NORMAL | HARD |
|---|---|---|---|
| slaps none, best riffs, supports Lucky | 100% | 88% | 69% |
| slaps half, the same | 100% | 100% | 98% |
| slaps four in five, the same | 100% | 100% | 100% |
| slaps half, argues every turn | 98% | 26% | 7% |

A player who never slaps can still win. A player who only argues mostly does not. These are the built fight's own numbers,
from `tests/battle.test.mjs`.

A loss retries at the fight, with CS9-11 already said.

### `ch09_four_headliners` THE THIRD BASEMENT (optional, a crowd fight)

THE PORCH (900 HP, Robe, everyone) and two Noise Complaints (520, Serve). L25. 110 XP and a jammy.

- It is a set, so it lasts. A beaten Noise Complaint is served again the next round, until QUIET. THE PORCH cannot be
  beaten before LOUD.
- One of her plays a string each round, and her portrait says which is next: COOL E, SUNNY A, BUSINESS D, SCREAM G. They
  do what the brief says.
- **QUIET** is round 5. Nobody on either side does any damage. Two of her are pixies. **LOUD** opens round 6: one hit on
  everybody across the stage, the biggest in the fight.
- The neighbor from downstairs is on the porch, in a robe. He moved here to get away from the band. *(new)*

| Player | EASY | NORMAL | HARD |
|---|---|---|---|
| STRUM only | 100% won, 6.0 rounds, cost 41% | 100%, 6.1, 60% | 100%, 6.2, 71% |
| best riffs | 100%, 6.0, 26% | 100%, 6.0, 26% | 100%, 6.0, 28% |

SUNNY's crowd and BUSINESS's AMP are not in the model. Both only help. The model's Noise Complaints come back at three
fifths of their HP.

### `ch09_cop` (optional)

One Mannequin with a lanyard. 40 XP. [Leave it] / [Say something]. It was not modeled.

## Party and progression

| Where | XP | Running | Level |
|---|---|---|---|
| start, critical path | | 3,996 | 25 |
| two fights in the mall | 160 | 4,156 | 25 |
| the ribbon cutting | 240 | 4,396 | 26 (at 4,190) |
| two fights on floor 37 | 170 | 4,566 | 27 (at 4,550) |
| Dad | 525 | 5,091 | 28 (at 4,925) |
| optional: food court 60, the set 110, the cop 40 | 210 | | |

1,095 on the critical path, as PROGRESSION has it. A save that has cleared everything starts at 4,246 and ends at 5,551,
which is level 29.

**Given.**

| Who | What | When | What it does |
|---|---|---|---|
| Phoenix | **COWARD, SIR** | CS9-11 | One enemy's next attack is halved and has to target Phoenix. 4 AMP |
| Diego | **STAMPED** | CS9-13 | He never starts a fight HIDING again |
| Lucky | **COUNT IN** | CS9-16 | Lucky spends their turn. One bandmate acts at once at +25%, or +50% if the player presses on the four. 3 AMP |

- **SYNTH tier 3** opens for Phoenix after CS9-11: Touch Base Offline and Pivot, on Cyan only, as PROGRESSION has them.
- **REARRANGEMENT** joins Bajonka's clipboard with the first invoice, so the first save that offers it is in Chapter 10. 1 @
  $5, floored at $0 like every invoice.
- **WELD** has no new mark. Mark IV is Chapter 10's. The critical path pays 30 SCRAP and the optional fights 18.
- No cover from Dad.

## Enemies

Stats are HP / ATK / DEF / SPD.

| id | Name | Size | Stats | Moves |
|---|---|---|---|---|
| `floor_model` | Floor Model | 48 | 520 / 56 / 26 / 16 | Pose (PHYS 75); Arm (PHYS 55, 25% STUCK). Weak: LOW |
| `loyalty_kiosk` | Loyalty Kiosk | 48 | 560 / 54 / 30 / 14 | Points (NOISE 70); Are You A Member (NOISE 42, everyone). Weak: HIGH |
| `the_sample` | The Sample | 32 | 440 / 54 / 16 / 27 | Spritz (NOISE 62, 25% DAZED). Weak: NOISE |
| `turnstile` | Turnstile | 48 | 600 / 58 / 40 / 12 | One At A Time (PHYS 85). Weak: LOW |
| `standing_desk` | Standing Desk | 48 | 580 / 58 / 28 / 19 | Stand (PHYS 80); All Hands (NOISE 45, everyone). Weak: HIGH |
| `hold_music` | HOLD MUSIC | 48 | 620 / 54 / 20 / 18 | Please Hold (NOISE 46, everyone). Weak: HIGH |
| `ceremonial_scissors` | CEREMONIAL SCISSORS | 64 | 900 / 58 / 24 / 22 | Snip (PHYS 95); Grand Opening (PHYS 50, everyone) |
| `big_check` | THE BIG CHECK | 64 | 700 / 50 / 12 / 10 | Three To Five Business Days (PHYS 60). Weak: NOISE |
| `noise_complaint` | Noise Complaint | 32 | 520 / 48 / 18 / 24 | Serve (PHYS 55) |
| `the_porch` | THE PORCH | 64 | 900 / 46 / 26 / 14 | Robe (NOISE 40, everyone) |
| `cop_mannequin` | Mannequin | 48 | 940 / 54 / 24 / 14 | Hold Still (nothing); Badge (PHYS 80) |
| `dad` | DAD | 64 | 4000 / 58 / 24 / last | Balloons. `boss`, `actsLast` |

Scan lines, in order, all *(new)*: "My brain thinks nobody's that size." / "My brain thinks we have four points." / "My brain
thinks it's bergamot." / "My brain thinks it goes both ways if you ask it." / "My brain thinks it's proud of itself." / "My
brain thinks we're third in line." / "My brain thinks they only open once." / "My brain thinks it's bigger than the money."
/ "My brain thinks somebody wrote that in pen." / "My brain thinks they brought chairs." / "My brain thinks he's
breathing." / "My brain thinks he's four feet away."

`dog` lines are only for the mall fights, because she is gone after that. The Sample: "Oh, who's a customer." *(new)* The
others have no voice.

## Try before you can't buy

Three glass cases in the concourse. RESERVE COLLECTION. *(new)* Prices have commas in them.

- Face a case and press Z. The card gives the piece, the price and one button: [Try it]. **One piece, for one fight.** It is
  worn in the next fight, whatever that is, and it goes back when the fight ends, win or lose.
- **The deposit is everything you have on you.** *(new)* The counter ticks to $0. A band with no money leaves ten SCRAP.
  A band with neither gets it for nothing: "Just take it. We can see you." *(new)* The deposit is not returned.
- One try, once, for the whole chapter.

| Piece *(new)* | Who | What it does | Price |
|---|---|---|---|
| **The Executive**, a guitar with no strings showing | Lucky | ATK +42, twice Mark III | $1,250,000 |
| **The Quiet Kit**, drums behind glass, with the glass | Sticky | DEF doubled; every THUD is a tasteful thud | $900,000 |
| **The Signature Cardigan** | Lucky, Phoenix or Diego | regen 10% a round; the wearer cannot go below 1 HP | $64,000 |

It is the best gear in the game so far and the player gets to miss it. The clerk never blinks. If it was worn into the
ribbon cutting, Lucky afterward: "It was a good guitar." `say diego` "It wasn't, man." *(new)*

## Items and money

- **Key items:** `clipping`, `invoice_beam`, `credit_ch09`, `tab_circuit`.
- **Gear:** `vanguard_badge`. WEAR. DEF +12, the best in the game, and a dental plan: 5% back a round. Punk gains are halved
  while anybody wears it and the PUNK label turns beige. The game does not comment. It shows on the sprite.
- **Drops:** half-ounces, coffee, loyalty points (nothing takes them).

**Money.** It opens at $0 and it ends at $0.

| Where | What | Counter |
|---|---|---|
| the third basement, optional | the band's cut | +11 |
| the lower level, optional | the scale, RETURNS, a tip jar; its counters | both ways |
| the glass, optional | the deposit | everything |
| the turnstiles on floor 37 | VISITORS: WHATEVER YOU HAVE *(new)*. With nothing: "It lets you in anyway. It seems let down." | to $0 |
| the assistant | PER DIEM | +5 |
| the stinger | BEAM EXTRACTION, 1 @ $5 | -5, to $0 |

So the balloon that says Net: $0 is always true, and the invoice always takes exactly everything.

## Sidequests

**THE BASEMENT CIRCUIT.** CS9-04 to CS9-06. The tab comes from the flyer on the pole by the save point and it names the way:
"Three basement doors, bottom of the boulevard. Walk down." It is open from CS9-02 until the Tower doors, on either side of
UNIT 3. The three can be played in any order except that the third is last. It pays crowd, eleven dollars, a jammy and the
credit.

- **The merch table** is in the first basement. LAMINATED / THIS PLANET ATE A MALL / ANSWERS TO 'YES.' *(new)* It is
  written to `vars.merch.ch9`.
- **LINER NOTES.** `credit_ch09` is her flyer. A save without `credit_ch08` finds that page on her fridge.

**GRAND OPENING, THE LINE, LOST PARENTS, YOU ARE HERE.** "The lower level", above.

**TRY BEFORE YOU CAN'T BUY.** Above. It is not a tab. It is a store.

**ANSWERS TO 'NO.'** CS9-17.

## The whole game, in this chapter

| Thread | Here |
|---|---|
| Newsreel | CS9-01, the third |
| Lyric sheet | CS9-18, with Lucky's three lines |
| Kurt's riff | gains the count-in, from CS9-16 on. The travel music starts on Lucky's four |
| The shoulder | gains the billboard |
| Dad reads the numbers | the boss |
| The ledger | the first invoice, in Bajonka's column |
| The zine | Issue 9: ten reviews, the lobby and the third basement as gigs, and a letter from A CONCERNED REGULAR GUY, who has seen the billboards and would like to be on one |
| The longbox | cover 9, 128x192: the billboard over the edge of the roof, the band looking up at it, the driver's seat turned away |
| The band photo | LUNCH BREAK, by A BEAM OPERATOR |
| Spot the cop | the store window has two Floor Models and a third one with a lanyard, breathing. `cop9` |
| Crate digging | in her house, by the office: SONGS ABOUT HER (VOL. 4), HOLD MUSIC (LIVE), and a tape, FOUR OF ME (C60), the keeper *(new)* |
| Blue bird 3 | on the Tower's sign. It says one word: "VALUE!" *(new)* |
| The neighbors | the one from downstairs, with the hole in his ceiling, on THE PORCH. "I moved four times." *(new)* |
| The Mikes | Mike VII, with the watch, in the second basement |
| Words stay | the migraine, on Dad's wall; the THUD, in the side of the ship, going away |
| Ringing | after the ribbon cutting and after the third basement |
| The road | two exit signs on the boulevard, both closed, both the usual two |
| Van talk | two talks on the shoulder before the landing, once each: what Lucky's dad does all day, and whether a mall has an outside |
| The tooth-radio | Kurt's jaw plays 104.1 while he sits on the boulevard. Shannon, once: "Don't sign anything." *(new)* |
| The poster | WANTED is on the mall's screens, between two sales |
| The setlist and the pit | the ribbon cutting; the third basement |
| The seventh song | It is not here. "They Came From the Sky!" waits for Chapter 12. Nothing in this chapter plays it, names it or hums it |

## Fourth wall

Three places, all Lucky talking to the machinery: the tutorial boxes and open enrollment with Dad, and the roll call on the
roof. None of them is near UNIT 3 or LUCKY: COME HOME.

## Audio

- **`ch09_under`**, "The Lid": the boulevard's tune heard through a floor, in the minor, over a bass that got here
  first.
- **`ch09_boulevard`**: the same four bars from every store, a quarter of a beat apart. Under LUCKY: COME HOME it stops.
- **`ch09_mall_battle`**. **`ch09_basements`**: through a wall, then not.
- **`ch09_four_headliners`**: four bass stems, one a string. QUIET is one of them alone.
- **`ch09_hold`**: hold music. It is Kurt's riff, with everything taken out. The band's set comes in over the top of it.
- **`ch09_dad`**: an air conditioner in 4/4. Each slap puts one of the band's parts back. Each balloon that lands takes one
  out.
- **`ch09_beam`**, **`ch09_rescue`**: the second is an engine that finds the beat.
- **`ch08_travel`** gains the count-in on one of its open slots.
- UNIT 3 has no music. A tube light, and nothing else.

## Content inventory

- **Maps:** ten, and five in the lower level; one of the ten is only for a cutscene, and a new state of `ch08_shoulder`.
- **Sprites:** Dad (map, battle, portrait, a migraine frame); Laserstein in cuffs; the assistant; the operator; Kool Thing in
  four moods (four map sheets, four portraits, two pixies); the house kid; Mike VII; the clerk; shareholders from three
  sheets; twelve enemies; Lucky in five steps of beige; the billboard with its engine; the ship and its beam; the core.
- **Tiles:** `california`, `tower` and `undermall`.
- **UI:** the balloon, growing, torn, landed and see-through; the newsprint balloon; ARGUE; the glass case card; the roll-call
  window; the count as four objects; the invoice.
- **Data:** ten reviews, two gigs, a photo, a cover, a crate, a lyric entry, two setlist gigs, two chatter talks, six tabs, seven shops.
- **Music:** ten songs, two of them in stems.

## Engine extensions required

| # | Extension | Where | Fallback |
|---|---|---|---|
| E9-1 | Balloons: a box that grows over a named part of the HUD, a breath to press on, torn or landed, and stays on a row. Click track, second tell, wide and AUTO | a pure `Balloon.js`; `BattleScene`, `BattleHUD`; built on Chapter 5's slap | the balloon on the stage above the band, not on the HUD |
| E9-2 | Dad's lines from the save: ordered, skipped when they do not apply, with an answer for zero and for no counters | `scripts/ch09.js`, `Stats.js` | none needed |
| E9-3 | Beige: five steps, Lucky's palette, a turn that is not the player's, support that takes it off | `scripts/ch09.js`, the palette swap Punk uses | a number beside Lucky's name |
| E9-4 | ARGUE: a row at the top of the list whose label is a different line each time | `setPart`, which exists | none needed |
| E9-5 | The roll call: the field's command window, going gray a row at a time and lighting again | `FieldCommandWindow`, `lock` and `unlock`, which exist | none needed |
| E9-6 | The count: four numbers on the beat and one press on the last, on the map and in a fight | `BeatClock.judge`; a script command `count` | a press with no timing |
| E9-7 | COUNT IN: a bandmate acts inside Lucky's turn | `BattleModel` | that bandmate goes next in the round, at +25% |
| E9-8 | COWARD, SIR: a forced target and half damage, for one attack | `BattleModel`, beside COMMUNE's half | none needed |
| E9-9 | Demo gear: worn for one fight in place of what is on, then put back, also after a loss or a load | `BattleModel.equipNow`, `vars.ch09_demo` | the piece as a one-fight stat bonus |
| E9-10 | A set where a beaten enemy comes back until a given round, a string a round, one round with no damage | `scripts/ch09.js` | two waves |
| E9-11 | An entry in the ledger that belongs to Bajonka | `Stats.js`, the LEDGER page | an ordinary line |
| E9-12 | A billboard whose words and picture change with a condition, one or all at once | a map overlay, `variants` | two maps |

The save stays `version: 2`.

## Tests

- **Fast.** `data.test`: ids resolve; every line tagged *(brief)* is present and exact; every NEXT line fits, names a way to
  walk, and names Z when it wants a press; Lucky has no line in `ch09_unit3` and the map has no enemy; the clipping's writer
  is never named in a `say`; Bajonka has no line, and nobody asks her one; no script or song in the chapter is "They Came From
  the Sky!"; the money table comes to $0 from every mix of optional scenes. `battle.test`: the balloon early, on, late and
  AUTO; beige up, down and at 4; ARGUE heals; the clipping always comes before the end; each of Dad's lines at none, one and
  many; COUNT IN; COWARD, SIR; the demo gear put back after a win, a loss and a load; the tables above, on the built fights.
- **`tests/chapter9_engine.mjs`**: a balloon over each row at 256x224; see-through on wide; the roll call; the count; the
  billboards.
- **`tests/chapter9.mjs`**, honest: `ch09_start.json` to the end, every canon line in order, the circuit played and the tab
  held. It writes `ch10_start.json`.
- **`tests/chapter9_wrong.mjs`**, the twin: no circuit, no tab, no counters; no balloon slapped, a loss, the retry; ARGUE
  until it is plain; the count missed three times; the glass with money, with SCRAP and with nothing; the badge worn.
- **`tests/chapter9_city.mjs`**, the lower level: both ways in and out, everybody and everything walked up to, every counter that
  takes or pays money, the four tabs, the directory's four stops, the two cabinets and the save they put back, the flower, and
  the gate after the shot.
- `tests/chapters.mjs` gains the handoff into 9. Every earlier chapter's suites stay green. New fights in the browser suites
  are seeded.

## Build slices

**Part one, one pull request.** (1) E9-12, E9-9, the NEXT lines. (2) The newsreel, the boulevard, the mall and its fights, the
glass. (3) The circuit: two short sets, her house, E9-10, the third basement. (4) UNIT 3 and the bolts. (5) Its art, sound
and tests. It ends on the empty frame, on TO BE CONTINUED.

**Part two, one pull request.** (6) The lobby and floor 37. (7) E9-1 to E9-4, E9-8, Dad. (8) The clipping, the badge, the
visa. (9) E9-5 to E9-7, the roof. (10) The walk, the shoulder, the invoice, E9-11, the zine, the cover, the photo. (11) The
proof, `ch10_start.json`, Chapter 10's stub, the bible and the roadmap.

## Risks and cuts

**Risks.**

1. **Covering the interface can feel broken.** Every balloon has the same frame, starts small where it is going to land,
   and comes off three ways. If players still lose the menu in the build, balloons stay off the command window for good.
2. **Two and three balloons a round is a lot of waiting.** At about two seconds each, they are the enemy's whole turn. If it
   drags, the sentences get shorter before the numbers change.
3. **ARGUE is a trap.** It tells the truth after one press. That is the lesson and it costs one turn.
4. **Kool Thing is a small chapter of her own.** She is four portraits, a house and a fight, all optional. She is the
   biggest thing on the cut list, and the last one on it.
5. **The roof has four things in a row that only this chapter does.** They are all small and all have a fallback.

**Cuts, in order.** The first is cut first.

1. `ch09_food_court`.
2. The second van talk.
3. The Quiet Kit and the Cardigan. The Executive stays.
4. The first two basements become one.
5. `ch09_open_plan`. Its XP moves to Dad.
6. Her four rooms become two, with two of her in each story and never both on screen.

**Never cut:** UNIT 3. NOW LEASING, and the beat too long; the missing billboard and the four bolts; nobody looking at the
dog; the clipping on the carpet; "You knew."; every command gray; the player taking the shot; the $5.

## Lucky's answers

1. **Bajonka's invoices take real money.** They come off the counter on screen and stop at $0.
2. **At full beige, Lucky says "I agree."** and loses a turn. The band can always stop it from happening.

## Calls made in this spec

**Story and staging.**

1. **Laserstein's deal is a ribbon cutting**, and the check is the thing the band breaks.
2. **Dad is four feet away and uses the intercom.**
3. **UNIT 3 has no line from Lucky at all.** The brief gives none, so nobody fills the silence.
4. **The billboard is stolen in a one-second blackout** on the walk back. She is chewing something that clinks. That is dog
   stuff.
5. **The assistant pays a per diem of five dollars**, so the invoice can take exactly that.
6. **RUN is on the roof's list and nowhere else.** The game's own command is BAIL. The row is new, it is already going
   gray, and Phoenix is right about it.
7. **The core of the beam falls onto the billboard** when Lucky breaks it. By the stinger it is under the deck on four
   bolts, which is where Chapter 11 finds it.
8. **Phoenix hands Lucky the zine first** this time. Nobody says why.
9. **The lyric is written after the clipping**, with Phoenix at the other end of the couch.
10. **Laserstein gets one last line.** He is next seen in Chapter 11.
11. **Mike VII is here.** Mike VIII and the claims window are left for a later chapter.
12. **The eternal worm is not in this chapter.** Nothing here fits it.

**Systems.**

13. **He talks at the end of the round, and that is his whole attack.** Slapping is the band's defense.
14. **A landed balloon stays on the row**, and comes off with support or TUNE.
15. **Beige only touches Lucky.**
16. **The count on the roof cannot be failed.** The third count takes any press.
17. **The deposit is everything you have on you.**
18. **COUNT IN and COWARD, SIR cost 3 and 4 AMP.** PROGRESSION gives them no cost.
19. **No new mark this chapter.**
20. **New names:** Floor Model, Loyalty Kiosk, The Sample, Turnstile, Standing Desk, Hold Music, Ceremonial Scissors, the
    Big Check, Noise Complaint, the Porch, The Executive, the Quiet Kit, the Signature Cardigan. None is a real person's or a
    real company's.

## Defaults used

- Bible open question 11: the beam grays out BAJONKA.
- The bible's sidequest open question 3: THE BASEMENT CIRCUIT is a tab.
- The badge can be worn and the game does not comment.
- `docs/PROGRESSION.md` as written for COUNT IN, COWARD, SIR, STAMPED, SYNTH tier 3 and REARRANGEMENT.
- The brief as written for the order of the beats, Kool Thing and the line under the billboard.

## Bible and roadmap changes the build makes

- **Roadmap:** Chapter 9's status; the built columns for the balloons, the invoice, the count, demo gear; the ledger rows
  below; Chapter 10's stub.
- **Bible:** open question 4 closed with Lucky's answer; Mike VII; the third newsreel and bird; the neighbor; the ninth cop;
  cover 9; what the shoulder carries.
- **`docs/chapters/CH09_BRIEF.md`:** the ribbon cutting, the per diem, ARGUE and beige.
- **`docs/PROGRESSION.md`:** the costs of the two moves; Chapter 9's full-clear level.

## What later chapters read

| State | Written | Read |
|---|---|---|
| `clipping` | CS9-12 | Ch 10: the fence |
| "since the clipping": Lucky has not forgiven Phoenix | CS9-12 | Ch 10: the toll |
| the billboard on the shoulder, and its keys | CS9-19 | Ch 11: Diego leaves in it. Ch 12: he comes back in it |
| the beam core, under the billboard's deck | CS9-16, CS9-19 | Ch 11: beside the amp. Ch 12: the nuclear amplifier |
| `count_in` | CS9-16 | Ch 10 on. Ch 11: flat |
| `vanguard_badge` | CS9-13 | anyone who wears it |
| invoices | CS9-19 | Ch 10: MISSED CUE. The credits total them |
| `stamped` | CS9-13 | every Vanguard fight |
| `flags.metKoolThing` (optional) | CS9-06 | Ch 12: the reveal of Dale Nixon, if it wants her |
| `flags.ch09_underBillboard` (optional) | CS9-17 | Ch 10: the hydrant |
| `vars.lyrics.ch9`, `vars.merch.ch9`, `credit_ch09`, `flags.mike7`, `flags.cop9`, `flags.ch09_bird` | the chapter | their threads |
| $0 | CS9-19 | Ch 10 opens on it |
