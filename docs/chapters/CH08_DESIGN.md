# Chapter 8 Design: The Golem's Grief

The build document for Chapter 8, the second chapter of Disc 2. It is written from `docs/chapters/CH08_BRIEF.md`, the
bible and `docs/PROGRESSION.md`, in the shape of `docs/DESIGN.md` and `docs/chapters/CH07_DESIGN.md`. Where this
document and `docs/ARCHITECTURE.md` disagree, ARCHITECTURE wins on how it is wired and this document wins on what the
chapter is. Everything the chapter needs that the engine does not have is listed once, under **Engine extensions
required**, with a fallback.

Target: about an hour and a half from the end of Chapter 7. Estimated 76 minutes on the critical path and 106 with
everything optional. It is built in two pull requests, split when Kurt kneels.

The comics have no pages for this chapter. Lines tagged *(brief)* are the brief's and go in as written. Lines tagged
*(new)* can be improved. NEXT hints, choice labels, item text, notices, enemy lines and system text are new whether or
not they carry the tag.

## Pillars

1. **You win by not winning.** Kurt could not be hurt in Chapter 6. He can be hurt now, and hurting him loses.
2. **Slow is a skill.** Chapter 2 taught the beat by speeding it up. This chapter is one beat every four seconds, and
   the hard part is waiting for it.
3. **You are putting your own town back.** The planet is Minnesota. The player chooses what stands on it, and walks
   around it in Chapter 10.
4. **Everybody has one job, and Sticky's is nothing.** Four people, four parts, none of them a hit.
5. **He is grieving the whole time.** The best joke in the chapter is that he is an airship. He never stops being sad
   about it.

## Scene-by-scene flow

Cutscene ids (CS8-nn) are script ids under `src/data/scripts/ch08_*.json`. Battle ids are keys in
`src/data/encounters.json` and `src/engine/battle/scripts/ch08.js`. Minutes are for a first-time reader.

| # | Scene | Toon | Map | Cutscenes and battles | min |
|---|---|---|---|---|---|
| 1 | The second newsreel | 0 | black and white cards | CS8-01 `ch08_start` | 2 |
| 2 | Everything is going the same way | 1 | `ch08_shuttle` | CS8-02 `ch08_heading`; the Strat; save | 6 |
| 3 | The core | 2 | `ch08_core` | CS8-03 `ch08_core`; Diego leads; **`ch08_staking`** | 9 |
| 4 | Put it back | 2 | `ch08_core` | CS8-04 `ch08_first_down`; the landmarks; **`ch08_open_house`** | 11 (+8) |
| 5 | The Model Home | 2 | `ch08_lots` | **`ch08_frontage`**; CS8-05 `ch08_model_home`; **`ch08_model_home`**; save | 13 |
| 6 | **Boss** | 2 to 1 | `ch08_bowl` | CS8-06 `ch08_kurt`; **`ch08_duel`** | 14 |
| 7 | God wanted | 1 | `ch08_bowl` | CS8-07 `ch08_he_said`; CS8-08 `ch08_tooth`; CS8-09 `ch08_kneel`. End of part one | 8 |
| 8 | A grieving airship | 1 | `ch08_shoulder`, `ch08_sky` | CS8-10 `ch08_airship`; the shoulder; CS8-11 `ch08_lyric`; CS8-12 `ch08_shannon` | 9 |
| 9 | The VFW, optional | 1 | `ch08_vfw` | CS8-13 `ch08_post13`; **`ch08_vfw_set`**; CS8-14 `ch08_check` | (+22) |
| 10 | I know an executive | 1 to 0 | `ch08_shoulder` | CS8-15 `ch08_stinger` | 4 |

Five encounters on the critical path, four optional.

**Flag spine.** Gating lives only in entity and exit conditions, so `__slime.warp` and `setFlag` can jump a test to any
scene.

```
ch07 -nextChapter-> ch08_start: state.chapter = 8, ch8Started, vars.ch08SaveBase, party heal
ch08_shuttle   ch08_heading -> ch08_strat (Diego's Strat, Mark I) -> save -> hatch
ch08_core      ch08_diegoLeads -> ch08_staking -> ch08_firstDown (the platform is set) -> gap 2
  -> ch08_open_house -> gap 3 -> ch08_lots -> ch08_frontage -> ch08_model_home -> save
ch08_bowl      ch08_duel -> ch08_heSaid -> ch08_wanted -> ch08_kneel (Kurt is the vehicle; Lucky leads again)
ch08_shoulder  ch08_airship -> ch08_lyric -> ch08_shannonGone -> [Set a course] -> ch08_stinger -> ch8Complete -> ch09_start
Side flags (never gate the spine): cleared_<id>, vars.ch08_set.<landmark>, ch08_garage, ch08_neighbor, ch08_bird, metDavid,
ch08_ham, cop8, mike6, ch08_boardLog, credit_ch08, sticker_vfw.
```

## Maps

All maps use the ARCHITECTURE section 4 format. Coordinates are left to the build and the playthrough test reads them
from the data. Every map has `"encounters": { "rate": 0, "pool": [] }`. Every step of the critical path has a `next`
line that names one step and which way to walk, with its arrow on that step.

| id | Name | W x H | Tileset | Exits | Save |
|---|---|---|---|---|---|
| `ch08_shuttle` | The committee shuttle | 20x14 | `interiors` | the hatch, to the core | the galley |
| `ch08_core` | The debris core | 48x41 | `space`, new ground tiles | S to the shuttle; N to the lots | no |
| `ch08_lots` | Phase One | 28x21 | the same | S to the core; N to the bowl | the model home's mailbox |
| `ch08_bowl` | The bowl | 24x38 | the same | S to the lots | no |
| `ch08_shoulder` | Kurt's shoulder | 24x14 | new `shoulder` | [Set a course] | the couch |
| `ch08_sky` | The way to anywhere | 40x24 | `space` | the shoulder; Post 13; Planet California | no |
| `ch08_vfw` | Post 13 | 24x18 | `interiors` | the door, to the sky | the corkboard |

- **`ch08_core`** is half a planet, seen from its own surface. It is ground at the south and open black at the north, and
  everything in the black is falling slowly toward one place. There are three gaps in it. Each has landmarks turning
  over it. The five hills on the horizon are Chapter 6's letters, D O O O O M, with one of the Os under the ground.
  Nobody remarks on them.
- **`ch08_lots`** is a subdivision. String, stakes, a gravel road, a sign: MINNESOTA ESTATES. PHASE ONE. One house, lit.
- **`ch08_bowl`** is a crater with Kurt sitting in it. He is 96 pixels tall and he does not look up.
- **`ch08_shoulder`** is home for Disc 2: rust plate, the couch, the pod on its bungee, the corkboard, Little Guy on a
  rivet, the shuttle strapped behind. There is room left on it. Later chapters add things.
- **`ch08_sky`** is the travel map. The player sprite is Kurt (`kurt_map`, 32x48). It has three places and two exit
  signs, both closed, both the usual two.

## PUT IT BACK

The chapter's map verb, and the lesson for its boss.

**The beat.** Kurt plays one chord every four seconds. On this chapter's maps the ground shows it: a ring runs in from
the edge of the screen and closes on the band as the chord lands. The chord is a low `word` at the edge of the screen.

**The input.** Face a landmark and press. **Hold as his arm comes up. Let go when it lands.** The landmark stops
turning and comes down with the player's thumb.

| Let go | What happens |
|---|---|
| on the beat (inside 180 ms; 320 ms on the wide setting; always on AUTO) | It is down. A deep THUD, a ring of dust. It is standing. |
| early | It swings back up. "He's not there yet, man." *(new)*, once. Try again on the next chord. |
| late | It lands crooked, slides, and lifts off. Try again. |

There is no cost for missing and no count of misses. The click track and the second tell both work on it. The windows
are twice Chapter 2's because the beat is four times as slow. After three misses in a row Diego says the count out loud
for one chord: "And... now." *(new)*

**Set it down, or let it go.** A landmark that has been brought to the ground asks once: [Set it down] / [Let it go].
Letting go is a real answer. It drifts off north and Chapter 10 shows what is there instead. Nothing is lost that a later
chapter needs. The choice is kept in `vars.ch08_set.<id>`: `down`, `gone`, or absent if nobody touched it. Absent counts
as `gone` in Chapter 10.

| Landmark | Where | What the band says *(new)* | Down, in Chapter 10 | Let go, in Chapter 10 |
|---|---|---|---|---|
| **The light rail platform** | gap 1, required | Lucky: "We were removed from that." | the train, under snow, still charging | cannot be let go |
| The Hard Luck Café | gap 2 | Phoenix: "My brain thinks the coffee survived." | open; the same coffee | a counter with no walls. Also open |
| Extreme Noise | gap 2 | Lucky: "The dollar bin's still in order." | the store, the crate, the cat | a sign on the lot: MOVED. CAT TOO. |
| City Sound | gap 2 | Diego: "Somebody's still practicing in there, man." | the hall, one door humming | one door, standing by itself, humming |
| The apartment building | gap 3 | Phoenix: "My brain thinks if we put that down we owe rent." | rent is due | no rent. No couch spot either |
| Zerkel Pit | gap 3 | Lucky: "It's a hole. How do you put down a hole?" | the pit | a hole. It is still the pit |
| A WORK IS LOVE billboard | gap 3 | Lucky: "No." | it is there, in the snow, lit | a nice view |

- One landmark over each gap is enough to cross it. Gap 1 has only the platform. Gaps 2 and 3 can be crossed on any of
  their three, or on none by the long way round, so letting everything go never strands anybody.
- Crossing on a landmark is walking on its roof. The way out is on the far side.
- **The hydrant** is already down. It is standing on bare ground at the south edge with the flyer on it. Nobody put it
  there. Chapter 10 needs it.
- **The garage.** While the band is at gap 3, a small garage goes past, a long way up, going north. The door is shut. It
  cannot be faced or pressed. Lucky watches it until it is gone. Nobody says anything, and the game does not name it.

## Slowest first

Near Kurt, gravity runs the running order. In every fight on `ch08_core` and `ch08_lots`, and in the boss, **the slowest
goes first.** The SETLIST is drawn upside down with a small HEAVY tag on it. One tip says it, once: "HEAVY. The slowest
goes first." *(new)*

- Sticky opens. Lucky closes. TEMPO DOWN on a bandmate is good. TEMPO UP on an enemy is good.
- Kurt himself always goes last. He is the last thing that happens in a round.
- Block the Scene, a setlist's first and last, and `actsLast` still win over it.
- It is off in the VFW.

## Cutscenes

Numbered steps are script commands in order. `say` lines name their speaker.

### CS8-01 `ch08_start`, the newsreel (chapter entry) Toon 0

1. `card` in the Chapter 7 newsreel style. THE VANGUARD REEL. NUMBER TWO.
2. Card: PLANET MINNESOTA: MISSING. Footage: the field, empty. `say lucky` "It's not missing. It's everywhere." *(new)*
3. Card: OFFICIALS REPORT NO SURVIVORS OF NOTE. Footage: the band, in the shuttle, eating. `say lucky` "Of note." *(new)*
4. Card, from the save: the SCRAP the band is carrying, as THEFT OF PLANET, 38 COUNTS. `say lucky` "That was on the
   ground." `say phoenix` "My brain thinks there was no ground." *(new)*
5. Card: IN SPORTS. Nothing under it. The film runs out.
6. Chapter card: CHAPTER 8. THE GOLEM'S GRIEF.

### CS8-02 `ch08_heading` Toon 1

1. The shuttle. The window is full of things going left. A mailbox. Half a bus shelter. A canoe.
2. `say shannon` "We're not steering." *(new)* She has the wheel. She lets go of it. Nothing changes.
3. Diego is at the glass, where Chapter 7 left him. `say diego` "It's him. He's got one chord and he's pulling." *(new)*
4. `say phoenix` "Pulling what?" `say diego` "Home, man." *(new)*
5. Out of the window: a curve of ground with a road on it. The road goes to the edge and stops.
6. Sticky holds out a hand for the Strat. Diego looks at him, then at it, and gives it over. The forge, twenty seconds.
   It comes back with a weld down the middle. `weld diego 1`. `say diego` "...It's heavier." *(new)* Sticky: CLANK.
   *(new)*
7. Free roam. Shannon stays with the shuttle. NEXT: "Down the ramp. The hatch is on the south wall."

### CS8-03 `ch08_core` Toon 2

1. The ramp. The ground is real and it is warm. The first chord lands. Everything on the map moves one pixel toward
   the north.
2. Lucky walks forward and stops. `say lucky` "Which way?" *(new)*
3. Diego steps past them with his eyes shut. `say diego` "He's not saying it in words." *(new)*
4. `set ch08_diegoLeads`. Diego is the one the player walks. Lucky follows. The field verb changes from [Slime] to
   **[Listen]**: Diego stops, the music drops to the chord alone, and an arrow of dust runs toward Kurt.
5. String across the path, and stakes. `say phoenix` "My brain thinks somebody is selling this." *(new)*
6. The first stake turns around. **`ch08_staking`**.

### CS8-04 `ch08_first_down` Toon 2

1. Gap 1. Over it, slowly turning, the light rail platform.
2. `say sticky` THUD, on the chord, with his foot. *(new)* Then again on the next one. The player watches two.
3. The tip, on screen until it works once: "HOLD as his arm comes up. LET GO when it lands." *(new)* A small picture of
   Kurt's arm goes up and down beside it with the chord.
4. The player does it. The platform comes down across the gap. `sfx thud`, `shake`.
5. `say diego` "He felt that." *(new)* Far off, the chord that follows is very slightly less loud.
6. NEXT: "Cross the platform. Keep north."

### CS8-05 `ch08_model_home` Toon 2

1. A house with one light on, on fresh sod. A sign: OPEN HOUSE. PLEASE REMOVE YOUR SHOES. *(new)* Nobody has shoes that
   come off.
2. `say phoenix` "My brain thinks nobody lives here." `say lucky` "Good. Then nobody'll mind." *(new)*
3. The porch light follows them. The door opens by itself. The house stands up. **`ch08_model_home`**.
4. After. The house sits down again with its door off. In the kitchen, a brochure: ANOTHER BEAUTIFUL PLANET FROM THE
   VANGUARD. GOD SAID WE COULD. *(new)* Diego folds it and puts it in his pocket.
5. The mailbox is a save point. Bajonka is asleep under it, with the clipboard. NEXT: "He's over the ridge. North."

### CS8-06 `ch08_kurt` Toon 2

1. The bowl. Kurt, sitting, the bass across his knees. Things land around him as he plays. A stop sign. A pew.
2. Lucky unslings the guitar. `say lucky` "He dropped a planet on us." *(new)*
3. `say diego` "Yeah." A chord. `say diego` "Now he's trying to pick it up." *(new)*
4. Sticky takes his sticks out, looks at Kurt, and puts them away again.
5. `say diego` "Don't be louder than him, man. Be with him." *(new)* It is the only instruction. **`ch08_duel`**.

### CS8-07 `ch08_he_said` Toon 1

1. Kurt's arm comes up and does not come down. The first silence since Chapter 6. `music none`, for four seconds.
2. He looks at the band. He looks at them one at a time.
3. `say kurt` "HE SAID. GOD WANTED." *(brief)*
4. Diego takes out the brochure and looks at it. `say diego` "Man, God doesn't do real estate." *(brief)*
5. Kurt lets the arm down. It does not make a sound. The ground settles, everywhere, about an inch.

### CS8-08 `ch08_tooth` Toon 1

1. A small voice, from inside Kurt's mouth. He opens it. One tooth has a light on it.
2. Bulletin `box`, Dad's voice: "This is a retention bulletin. Laserstein is under arrest. I arrested him. He is
   comfortable." *(new)*
3. "We have uncovered a Laserstein-Slime conspiracy. The band is wanted. If you see the band, do not book them." *(new)*
4. `say lucky` "He said my name right." *(new)* Nobody has an answer to that.
5. `say phoenix` "My brain thinks he put quotation marks around arrest." *(new)*
6. `insert` the poster: WANTED. FOUR INDIVIDUALS AND A DOG. REWARD: $1,399. *(new)* Lucky takes out the Pothole Invoice
   and holds it beside the poster. $1,400. `say lucky` "We're worth less than the hole." *(new)*
7. Kurt shuts his mouth. The radio goes on, quieter.

### CS8-09 `ch08_kneel` Toon 1

1. Kurt stands. It takes a while. He looks at the ground he made, and at where it stops.
2. He kneels and puts one hand flat on the ground, palm up.
3. Diego goes first. Then Bajonka. Then everybody. Climbing is the player's: a ladder of rivets, six steps.
4. Sticky and Shannon run four bungee cords from the shuttle to his back. `word` SPROING, one per cord. *(new)*
5. He stands up, and the ground goes away. He plays the chord, once, and the stars bend in around them.
6. `set ch08_kneel`. Lucky leads again.

### CS8-10 `ch08_airship` Toon 1

1. `ch08_sky`, for the first time. Kurt is the player sprite. The travel music starts: his riff, with Phoenix's four
   notes on top of it.
2. `say lucky` "We have an airship." *(brief)*
3. `say diego` "He's not an airship, man. He's grieving." *(brief)*
4. `say lucky` "He's a grieving airship." *(brief)*
5. Kurt: one note, very low. *(brief)* The screen shakes by one pixel.
6. The player can fly. Post 13 blinks, small and out of the way. Planet California is locked until the shoulder is done:
   "Not tonight. Somebody has to sleep." *(new)* NEXT: "Press Z right here to land on Kurt's shoulder."

### CS8-11 `ch08_lyric` Toon 1

1. The shoulder at night. The couch has been unstrapped. Everybody is on it but Diego, who is sitting against Kurt's
   neck.
2. Lucky has the notebook. `{"lyric": 8}`: Lucky's three lines, verbatim, and the player picks one.
   - "you can't bring it back"
   - "oh, my back!"
   - "I am the stone that screams."
3. Kurt hums under it. He is about a half step flat. Nobody corrects him.

### CS8-12 `ch08_shannon` Toon 1

1. Morning. Shannon has a bag and her armchair's one good cushion. The shuttle's engine is running.
2. `say lucky` "Where are you going?" `say shannon` "A committee." *(new)*
3. `say lucky` "You're the only adult we have." *(new)*
4. `say shannon` "You don't need an adult. You need a drummer. Different problem." *(brief)*
5. Sticky is sitting right there. She looks at him. `say shannon` "I know what I said." *(new)*
6. She gives Lucky the radio's frequency on a matchbook and leaves in one of the shuttle's escape pods. The shuttle
   stays. `set ch08_shannonGone`.
7. [Set a course] is open on Kurt's ear: PLANET CALIFORNIA / POST 13 / NOT YET.

### CS8-13 `ch08_post13` Toon 1, optional

1. A flat rock with a flat building on it. Snow on the roof, on no planet. Kurt sits down beside it. He is taller than
   it is.
2. The sign: VETERANS OF FOREIGN WORLDS. POST 13. FRIDAY. MEAT RAFFLE. PULL TABS. LIVE MUSIC (TBD). *(brief)* `say lucky`
   "Who's playing?" `say phoenix` "My brain thinks we're TBD." *(new)*
3. Inside. Nine regulars, a bartender, a pull-tab booth, and a television nobody has turned down since the war. The bar
   goes quiet for as long as it takes to see that nobody is from the raffle.
4. The bartender. `say mike6` "Mike. The sixth. You the TBD?" *(new)*
5. The stage is a carpet. The setlist plate has a coffee ring on it. **`ch08_vfw_set`** when the player says so.

### CS8-14 `ch08_check` Toon 1, optional

1. The lights come up, which is one light. A man by the door is coiling a cable. Nameplate: DAVID.
2. `say lucky` "Who did that?" `say david` "Check." *(brief)*
3. `say diego` "You play, man?" `say david` "I do sound." *(brief)* He goes on coiling.
4. The raffle drum. The number is the band's. `item ham`. `money +60`, a bar tab of sixty, `money -60`. *(new)*
5. `say mike6` "You can keep the ham." *(new)*
6. `set metDavid`, `sticker_vfw`, nine in the crowd bank.
7. Free roam in the room. **The guitar case** under the board: "The latches have dust on them." *(brief)* **The board
   log**, a spiral notebook, six lines in one handwriting. The fourth, years back: W. O. WILLIAMS. VOX. Under the number:
   "Didn't need it." *(brief)* The last line is tonight's: TBD. GTR DOWN. VOX UP. *(new)* Nobody reads any of it out.

### CS8-15 `ch08_stinger` Toon 1 to 0

1. Kurt's shoulder. `say lucky` "I know an executive." *(brief)* Course set.
2. The Pothole Invoice, `insert`. A new line prints under the old one: LATE FEE. *(brief)*
3. The band photo. A satellite passes. WANTED, by A SATELLITE, FOR A POSTER.
4. The mail: Issue 8 of the zine. Lucky opens it. One page is torn out, close to the staples. `say lucky` "It's missing a
   page." Nobody says anything. Phoenix looks at Kurt's neck. *(new)*
5. Later. Lucky is asleep on the couch. Phoenix is at the bulletin feed on the corkboard. The wanted notice. Then, in
   zine type: *"I quit because they suck." — R., former drummer.* *(brief)* Then the committee minutes.
6. Phoenix looks at the couch. Phoenix closes the feed. The light goes off their face.
7. Kurt plays the chord. `set ch8Complete`. `save`. `nextChapter`.

## Battles

The tables were modeled on the shipped battle engine with 200 seeded runs a row. The gear is the Chapter 7 full-clear
save's, with no pedals and no skill nodes past the given ones. "Cost" is the share of the band's whole HP that is gone
at the end of a win.

### The core (HEAVY: slowest first)

| id | Enemies | Where | XP | SCRAP |
|---|---|---|---|---|
| `ch08_staking` | Survey Stake, For Sale Sign, Survey Stake | the core | 60 | 6 |
| `ch08_open_house` | Porch Light, For Sale Sign, Porch Light | the core | 60 | 6 |
| `ch08_frontage` | Survey Stake, Porch Light, For Sale Sign, Survey Stake | the lots | 60 | 6 |
| `ch08_easement` (optional) | Survey Stake, Porch Light | the core, the long way round | 50 | 6 |
| `ch08_setback` (optional) | For Sale Sign, For Sale Sign | the core, the long way round the third gap | 50 | 6 |

| Fight | STRUM only, NORMAL | Best riffs, NORMAL | STRUM only, HARD | Best riffs, HARD |
|---|---|---|---|---|
| `ch08_staking` (L22) | 100% won, 3.2 rounds, cost 34% | 100%, 2.7, 20% | 99%, 3.8, 46% | 100%, 3.1, 25% |
| `ch08_open_house` (L22) | 100%, 3.0, 36% | 100%, 2.6, 22% | 98%, 3.5, 48% | 100%, 3.3, 26% |
| `ch08_frontage` (L23) | 99%, 3.9, 53% | 100%, 3.7, 30% | 76%, 4.6, 65% | 95%, 4.6, 42% |
| `ch08_easement` (L22) | 100%, 2.6, 14% | 100%, 2.1, 8% | 100%, 3.1, 23% | 100%, 2.4, 13% |
| `ch08_setback` (L22) | 100%, 1.9, 30% | 100%, 1.7, 19% | 100%, 2.0, 38% | 100%, 1.9, 23% |

### `ch08_model_home` THE MODEL HOME

2000 HP, ATK 52, DEF 24, SPD 20. L23. 230 XP, 6 SCRAP. A normal boss, and it can be lost.

- **The door.** It starts each round shut, at DEF 110. On its own turn it opens to show the kitchen, and until the round
  ends it has no DEF at all.
- **Slowest first is the trick.** At SPD 20 it goes in the middle. TEMPO DOWN moves it to the front of the round,
  and then the whole band hits it open. TEMPO DOWN always lands on it, from any source.
- **Left alone, it opens too late.** The band's speeds sit around 20 too, so most rounds the house goes last or close to it. The door
  opens when there is nobody left to hit it.
- **The fight teaches itself.** DOOR: SHUT or DOOR: OPEN is written under the SETLIST the whole time. Each step gets one
  tip when it happens, every time the fight is tried *(all new)*:

| When | What it says |
|---|---|
| the first hit on the shut door | "The door is SHUT. Hits barely count. It opens on the house's turn." |
| a round nobody hit it open | "The door shuts. Nobody got in." |
| round 2, not slowed yet | Phoenix: "My brain thinks slow goes first here. If the house was slower, it'd have to open up before we hit it." |
| round 2, and every second round until it is slowed | "Phoenix's ROOT NOTE slows the house. TEMPO DOWN makes it go first." The riff and its owner come from the band as it stands. |
| it is slowed | "The house is slow. Next round it goes first, and the door opens first." |
| it opens with the band still to play | "The door is OPEN until the round ends. Hit it now." |
| the slow wears off | "The house is back up to speed." |

- **Moves.** Front Door (PHYS 95). Every third round, The Tour (NOISE 65, everyone): "And this is the half bath." *(new)*

| Player | EASY | NORMAL | HARD |
|---|---|---|---|
| STRUM only | 100% won, 4.5 rounds, cost 33% | 86%, 5.8, 57% | 64%, 6.6, 73% |
| best riffs, never slows it | 100%, 4.4, 16% | 100%, 6.1, 24% | 98%, 7.7, 35% |
| best riffs, slows it | 100%, 2.9, 11% | 100%, 3.8, 18% | 100%, 4.6, 21% |

Slowing it saves two rounds on NORMAL and three on HARD.

### `ch08_duel` BOSS: SLUDGE DUEL II (Toon 2 to 1)

Chapter 6's HUD: his bar across the top, GRAVITY under it. **This time the bar moves.** 550 XP.

**Two bars, and one of them is a trap.**

- **KURT.** 6,000 HP. It starts lower by two fifths of everything the band did to him in Chapter 6, up to 1,500.
  Diego, round 1, if there is any: "That part was us, man." *(new)* His numbers are honest: 6,000 HP, DEF 10, and
  every riff the player owns works on him. At 75, 50 and 25% the ground cracks across the stage and a piece of it leaves. At 0 the fight is
  lost, with its own card: **"You beat the golem. There was nothing left to stand on."** *(brief)*
- **THE PLANET.** 0 to 100, drawn as ground filling in under the band's feet. At 100 the fight is won.
- A wiped party is an ordinary game over.
- His 6,000 is the same on every difficulty. HARD hurts the band more and gives no extra room to hit him.

**The four parts.** Each is at the top of that member's command list in this fight and costs no AMP. The rest of the
menu works as always, and all of it hurts him.

| Order | Who | Part | On the beat, or right | Wrong |
|---|---|---|---|---|
| 1 | Sticky | **REST.** The 13-step grid opens for one bar. Press nothing. | +2, then +4, then +6 for every one after, in a row | any press plays it: a hit lands on Kurt and the row starts over |
| 2 | Phoenix | **DRONE.** One key held under his chord. | everything the band adds is worth half again for four rounds; on the rounds after the first the row reads HOLD | cannot go wrong |
| 3 | Diego | **COMMUNE.** He says one thing. | +6 | "He can't hear you. It's the volume." *(Chapter 6's line)* |
| 4 | Lucky | **SLOW BEAT.** Hold as his arm comes up, let go when it lands. | +7 | +3 |
| 5 | Kurt | the dirge, everyone, NOISE | each part that was right takes a fifth off it | |

- **COMMUNE only works if nobody has hit Kurt since the round began.** Sticky and Phoenix go before Diego, so the
  player finds out on the spot which of them was too loud.
- **All four right in one round** and Kurt gets 180 HP back. A crack closes.
- **The dirge** is POW 90 at ATK 56 with nothing matched, and a fifth of that with everything matched. It is the
  only thing he does. Being good at the fight is what keeps the band alive, so nobody has to choose between them.
- **REST has mercy in it.** The first 400 ms of the bar do not count, so the press that chose REST cannot spoil it.
  On AUTO it always passes.
- **Punk** starts at 50 and only falls. It is at 0 for the last beat.
- **BAJONKA** is gray: "She is sitting this one out." *(new)*

**COMMUNE, in order.** Each works once. The last one repeats.

1. Diego: "Hey, man. It's us." *(new)* Skipped, already counted, if Diego tried to talk to him in Chapter 6
   (`flags.ch06_talkedKurt`).
2. Diego: "It's a good chord. It's just carrying a lot." *(new)*
3. Diego: "We have your record, man." *(bible)* Only with the Mystery 7-inch. Kurt: one note. It is worth double.
4. Diego: "You didn't break it by yourself." *(new)*
5. Diego: "Nobody told you God wanted it, man. A guy with a yacht did." *(brief)*

**How the player finds out.** Nobody explains the fight, and nobody is allowed to miss it.

- Round 1: the first hit on him shows a crack, and Phoenix says: "My brain thinks the ground did that." *(new)*
- At 75%: Sticky's row glows. At 50%: Diego: "Man. We're standing on what you're hitting." *(new)* At 25%: the music drops
  out for a bar and the command list opens on the part.
- After the card, the retry starts at the fight, and Diego's line in CS8-06 is on screen when it does.

| Player, L23 | EASY | NORMAL | HARD |
|---|---|---|---|
| STRUM only | 0% won. Kurt breaks 45 in 100 | 0%. Kurt breaks 9 in 100 | 0%. Kurt breaks 1 in 100 |
| best riffs and healing | 0%. Kurt breaks every time | 0%. Kurt breaks 91 in 100 | 0%. Kurt breaks 76 in 100 |
| half parts, half riffs | 45%, 14.7 rounds, cost 58% | 14%, 12.6, 61% | 8%, 12.5, 69% |
| plays the parts, one turn in five is a riff | 100%, 8.2, 35% | 89%, 8.5, 48% | 76%, 8.4, 52% |
| plays the parts, half on the beat | 100%, 5.7, 25% | 99%, 5.8, 33% | 94%, 6.0, 39% |
| plays the parts, 80 in 100 on the beat | 100%, 4.8, 17% | 100%, 4.9, 24% | 100%, 4.9, 27% |

A player who understands it wins, even with bad timing. A player who fights him loses every time. The table does not
count the skipped first handle or the record's double, which only make it kinder.

### `ch08_vfw_set` THE VFW (optional, a crowd fight)

THE TELEVISION (620 HP, The News, everyone), THE MEAT RAFFLE (520, Ham), FOLDED ARMS (480, DEF 34, Not Impressed). 110
XP and a jammy. Nine in the crowd.

- **The mix.** An 8-pixel strip under the windows: a board, four faders, one hand. Each round one fader goes up and that
  bandmate does 30% more. Another comes down and does 15% less. He turns up whoever did the least last round and turns
  down whoever did the most. Nobody explains it.
- **Round 1.** `say lucky` "More guitar!" The vocal goes up. A voice from the dark: "Turn down." Diego looks behind him.
  He is the only one there. He turns down. *(new, from the brief)*
- **The pit** is one man, who stands up. That is all he does. It counts.
- **No ringing** on the map afterward. The mix is good.

| Player, L24 | EASY | NORMAL | HARD |
|---|---|---|---|
| STRUM only | 100% won, 2.2 rounds, cost 17% | 100%, 2.9, 34% | 100%, 3.4, 52% |
| best riffs | 100%, 2.0, 12% | 100%, 2.4, 22% | 100%, 3.0, 27% |

The table used a fixed order of faders. The real rule needs the build.

## Party and progression

| Where | XP | Running | Level |
|---|---|---|---|
| start, critical path | | 3,036 | 22 |
| three fights in the core and the lots | 180 | 3,216 | 23 (at 3,200) |
| the Model Home | 230 | 3,446 | 23 |
| Sludge Duel II | 550 | 3,996 | 25 (at 3,845) |
| optional: two fights 100, the cop 40, the VFW 110 | 250 | 4,246 | 26 (at 4,190) |

960 on the critical path, as PROGRESSION has it.

**Given after the boss.** What each of them did for Kurt is a move they keep.

| Who | Move | Cost | What it does |
|---|---|---|---|
| Lucky | **SLOW BEAT** | 4 AMP | Hold and let go. POW 220 and TEMPO DOWN on the beat, POW 110 off it. One enemy |
| Phoenix | **DRONE** | 5 AMP | Three rounds. The band gets 2 AMP each at the start of each |
| Diego | **COMMUNE** | 6 AMP, once a fight | A boss's next attack does half |
| Sticky | **REST** | none | +6 AMP. His next hit does half again. No grid outside the duel |

- SYNTH tier 2 opens for Phoenix: Filter Sweep and Sidechain, as PROGRESSION has them.
- **WELD** goes one mark further, to Mark III, for 20 SCRAP. The Strat is welded to Mark I in CS8-02, ATK +17, HIGH, free.
  Its Mark II costs 16. The critical path gives 24 SCRAP and the optional fights 12.
- No cover from Kurt.
- Equipment on sprites: the welded Strat gets a layer for Diego's map and battle sheets, or a line in `data.test`.

## Enemies

Stats are HP / ATK / DEF / SPD.

| id | Name | Size | Stats | Moves |
|---|---|---|---|---|
| `survey_stake` | Survey Stake | 32 | 500 / 54 / 20 / 23 | Poke (PHYS 70); Property Line (PHYS 45, 30% STUCK). Weak: LOW |
| `for_sale_sign` | For Sale Sign | 32 | 460 / 54 / 16 / 14 | Swing (PHYS 80); Motivated (NOISE 45, everyone). Weak: HIGH |
| `porch_light` | Porch Light | 32 | 420 / 52 / 14 / 26 | Glare (NOISE 60, 25% DAZED). Weak: NOISE |
| `model_home` | THE MODEL HOME | 96 | 2000 / 52 / 24 / 20 | Front Door; The Tour. `boss` |
| `kurt_grief` | KURT BREEZESTEIN | 96 | 6000 / 56 / 10 / 6 | Dirge. `boss`, `actsLast`, loses the fight at 0 |
| `the_television` | The Television | 64 | 620 / 52 / 20 / 18 | The News (NOISE 42, everyone). Weak: LOW |
| `meat_raffle` | The Meat Raffle | 32 | 520 / 54 / 18 / 20 | Ham (PHYS 75) |
| `folded_arms_vfw` | Folded Arms | 32 | 480 / 50 / 34 / 12 | Not Impressed (PHYS 60). Weak: HIGH |
| `cop_regular` | Tenth Regular | 32 | 900 / 52 / 22 / 14 | Small Talk (NOISE 60); Backup (ATK up) |

Scan lines, in order, all *(new)*: "My brain thinks it's very sure where that line is." / "My brain thinks it doesn't own
this either." / "My brain thinks nobody's home." / "My brain thinks it's never been cooked in." / "My brain thinks he's
not fighting us." / "My brain thinks it's been the same news." / "My brain thinks we could use a ham." / "My brain thinks
that's applause, for him." / "My brain thinks he's drinking water."

`dog` lines: the Model Home: "NO PETS." It says it once and then lets her in. *(new)* The others have no voice. Kurt has
none.

## Items and money

- **Key items:** `brochure`, `matchbook` (Shannon's frequency), `wanted_poster`, `credit_ch08`, `tab_vfw`.
- **The ham** (`ham`): a consumable. It heals the whole band by half. "ONE HAM. WON FAIRLY." *(new)*
- **Gear:** `red_strat_welded` (Mark I, II, III); Mark III of the hubcap guitar and the synth.
- **Sticker:** `sticker_vfw`, POST 13, AMP +3, from the VFW.
- **Amp:** `bingo_pa`, the Bingo PA, LCK +10 and STRUM gives 4 AMP. It sits by the sound board. After the set there is a note on it: TO THE
  BAND. WE GOT A NEW ONE. THIS ONE IS LOUDER. *(new)* `ch08_bingoTaken`.
- **The Pothole Invoice**: "LATE FEE" is added to its text from CS8-15. The amount is left blank.
- **Drops:** half-ounces, coffee, parts.
- **Money.** $0. The VFW pays 60 and costs 60. The chapter ends at $0, with a ham if the band played.

## Sidequests

**PUT IT BACK.** Above. The tab comes with the first landmark after the platform, and lists what is down and what was let
go.

**THE VFW.** Above. The tab is on the shoulder's corkboard from CS8-10: a flyer with tabs, and one is already gone.
It can be played any time before the course is set. It cannot be reached afterward.

- **The merch table.** The band sets one up by the pull tabs. A three-way choice: POST 13 / GRIEVING AIRSHIP / LATE FEE
  *(new)*. The regulars buy it to be polite. It is written to `vars.merch.ch8`.
- **LINER NOTES.** `credit_ch08` is on the wall of signed setlists. "BASS: DALE NIXON. HE FIXED THE FURNACE." *(new)* A
  save without `credit_ch07` finds that page beside it.

## The whole game, in this chapter

| Thread | Here |
|---|---|
| Newsreel | CS8-01, the second |
| Lyric sheet | CS8-11, with Lucky's three lines |
| Kurt's riff | the travel music, from CS8-10: his chord, the four notes and the drone |
| The zine | Issue 8: nine reviews, the VFW show in three grades, a page torn out, a letter from A CONCERNED REGULAR GUY about a planet being put back where he could see it |
| The longbox | cover 8, 128x192: Kurt kneeling, the band and Bajonka on his shoulder |
| The band photo | WANTED, by A SATELLITE, FOR A POSTER. Seen from above. Bajonka is looking up |
| Spot the cop | the sign says nine regulars and the player can count ten. The tenth is under the wanted notice, drinking water. [Leave it] / [Say something] starts the fight. `cop8` |
| Crate digging | under the pull-tab booth: POLKAS FOR ONE, THE SOUND OF A FURNACE, and a tape, VFW (C60), the keeper *(new)* |
| Blue bird 2 | on a For Sale sign in the lots. It says one word: "SOLD!" *(new)* |
| The neighbors | the Completist, on a rock of his own in the core, with one shelf. "You can't get this planet anymore. This is a repress." *(new)* |
| The Mikes | Mike VI tends bar at Post 13 |
| Words stay | the hills of the core are Chapter 6's letters; four SPROINGs on Kurt's back, for good |
| The road | two exit signs in the sky, both closed, both the usual two |
| Van talk | two talks on the shoulder, once each: whose turn it is to drive, and what Kurt eats |
| The merch table, the pit, a setlist | at the VFW |
| The tooth-radio and the poster | CS8-08. Press Kurt's jaw on the shoulder for a bulletin, Shannon or static. The poster is on every corkboard from here on |
| Clauses | TERMS works as in Chapter 7, in a fight. No bridges here: Diego walks in front, and Lucky is the one who shouts them |

## Fourth wall

The airship (CS8-10), and the newsreel, which is Lucky arguing with cards. Lucky does not speak to the player.

## Audio

- **`ch08_dirge`**: one chord every four seconds, and wind. On the core its volume follows how far away he is.
- **`ch08_core_battle`**: the chord with a slow kick between.
- **`ch08_duel`**: five stems. The chord is his. The other four are the band's parts, and each is only heard in a round in
  which that member played it right. Sticky's stem is silence: when he rests, the wind stops.
- **`ch08_travel`**: the Disc 2 travel music. His riff, `four_notes`, the drone. One slot is left open for each
  chapter after.
- **`ch08_vfw`**: a television and a furnace. **`ch08_vfw_set`**: the band, well mixed.

## Content inventory

- **Maps:** seven. The shuttle is Chapter 7's map with a new id and state.
- **Sprites:** seven landmarks (about 64x64, each with a roof that can be walked); three ordinary enemies; the Model Home,
  door shut, open and standing; Kurt seated, arm up, arm down, looking, kneeling, and his 32x48 vehicle sheet, which is
  drawn; the television, the raffle, folded arms; David; nine regulars from four sheets; Mike VI; the tenth regular.
- **Tiles:** core ground, sod and string, the shoulder's rust plate, the VFW's paneling and carpet.
- **UI:** the beat ring; PLANET; HEAVY; the REST grid; the mix strip; the poster; the torn page; the brochure.
- **Data:** nine reviews, a gig, a photo, a cover, a crate, a lyric entry, a setlist gig, two chatter talks, tabs.
- **Music:** six songs, two of them in stems.

## Engine extensions required

| # | Extension | Where | Fallback |
|---|---|---|---|
| E8-1 | The slow beat: hold, release, judge early, on or late; one clock for the map and the fight; click track and second tell | `BeatClock.js`, a pure `SlowBeat.js` | one press on the beat, no hold |
| E8-2 | Slowest first: `"order": "heavy"` on an encounter, the SETLIST drawn upside down | `BattleModel.rollOrder`, `BattleHUD` | none needed; it is one sort |
| E8-3 | Landmarks: an entity that turns over a gap, comes down, becomes floor, and is kept in the save | `ExploreScene`, `Landmark.js`, beside `Clause.js` | a cutscene per landmark after the input |
| E8-4 | A loss with its own card: an enemy whose 0 HP loses the fight, a line for the card, retry at the fight | `BattleModel`, `scripts/ch08.js`, `GameOverScene` | none; it is the chapter |
| E8-5 | The parts: four fight-only commands, a second stage bar, damage that falls by parts, a REST grid that wants no press | `scripts/ch08.js`, `BattleHUD` | REST as a plain command that always works |
| E8-6 | Who leads: any member as the walking sprite, with that member's field verb | `ExploreScene`, `Followers` | Diego in front in cutscenes only |
| E8-7 | Kurt as the vehicle, places on a sky map, and [Set a course] | the van's map code from Chapter 2 | a menu |
| E8-8 | The mix strip under the battle frame, and a per-member damage multiplier that the round sets | `BattleScene`, `ui/MixStrip.js` | the strip without the hand. Chapter 12 needs it |
| E8-9 | SLOW BEAT, DRONE, COMMUNE and REST as moves | `riffs.json`, `BattleModel`, `battlefx.json` | none needed |
| E8-10 | Marks past II, and a third instrument in WELD | `equipment.json`; `weld.next` exists | none needed |
| E8-11 | A zine issue with a torn page; the bulletin feed | `ZinePage.js`; the feed is a `box` | a plain page that says it is missing |
| E8-12 | Stems switched on by round | `Audio`, on Chapter 7's stem switch | one song |

The save stays `version: 2`. `vars.ch08_set` is new.

## Tests

- **Fast.** `data.test`: ids resolve; the brief's lines are present and exact; Kurt has exactly one line in the chapter
  and it is four words; W. O. WILLIAMS appears once and in no `say`; nothing in the garage's data names it; no spoken
  line mentions the torn page's writer; Bajonka has no line and nobody asks her one; every landmark has a `down` and a
  `gone` for Chapter 10. `battle.test`: heavy order with ties; the duel's two losses and one win; COMMUNE refused after a
  hit; REST pressed and not pressed; the starting bar from three different `ch06_dealt` values; the tables above, again,
  on the built fights. `field.test`: the slow beat early, on, late and AUTO; all gaps crossed with everything let go.
- **`tests/chapter8_engine.mjs`**: the ring and the hold on the real map; a landmark down, then kept after a load;
  Diego's [Listen]; the mix strip inside the frame with the HUD's margins; the sky map.
- **`tests/chapter8.mjs`**, honest: `ch08_start.json` to the end with every canon line in order, the VFW played. It
  writes `ch09_start.json`.
- **`tests/chapter8_wrong.mjs`**, the twin: Kurt beaten, the card read, the retry won; a wiped party; everything let go;
  every beat missed; REST pressed; the VFW skipped; a save with no Mystery 7-inch and nothing dealt in Chapter 6.
- `tests/chapters.mjs` gains the handoff into 8. Every earlier chapter's suites stay green. New duel and core fights in
  the browser suites are seeded.

## Build slices

**Part one, one pull request.** (1) E8-1 to E8-3, E8-6. (2) The newsreel, the shuttle, the core, the landmarks, the lots.
(3) Slowest first in the fights, the Model Home. (4) E8-4, E8-5, E8-12, the duel. (5) CS8-07 to CS8-09, its art, sound
and tests. It ends when Kurt stands up, on TO BE CONTINUED.

**Part two, one pull request.** (6) The sky, the shoulder, the four moves, SYNTH tier 2, Mark III. (7) The VFW and the
strip. (8) Shannon, the stinger, the zine, the cover, the photo. (9) The proof, `ch09_start.json`, Chapter 9's stub, the
bible and the roadmap.

## Risks and cuts

**Risks.**

1. **A boss that punishes fighting can feel like a trick.** The crack, three warnings, the parts at the top of the menu
   and a retry at the fight are all there so that the first loss, if there is one, teaches it.
2. **Four seconds is a long time.** If the hold feels dead in the build, the chord goes to three seconds before anything
   else changes.
3. **REST can look broken.** The screen has to say that nothing is the right answer. The grid is gray, and the row says
   REST in it.
4. **The landmarks are seven big sprites and two states each in Chapter 10.** The Chapter 10 half is only a promise here.
5. **The Model Home's trick is told in the fight.** Nobody needs the booklet for it. See its table.

**Cuts, in order.** The first is cut first.

1. `ch08_easement` and `ch08_setback`.
2. The merch table at the VFW.
3. City Sound, then the billboard, as landmarks.
4. One of the two shoulder talks.
5. `ch08_open_house`. Its XP moves to the Model Home.
6. The sky as a map. It becomes a menu on Kurt's ear.

**Never cut:** the bar that moves; the card; not playing as a move; "HE SAID. GOD WANTED."; the kneel; the grieving
airship; Shannon's last line; the page torn out and nobody saying so; Phoenix closing the feed; the dust on the
latches.

## Lucky's answers

1. **The VFW** is never required. It is an optional stop.
2. **The landmarks** are the seven in PUT IT BACK: the light rail platform, the Hard Luck Café, Extreme Noise, City Sound,
   the apartment building, Zerkel Pit and a WORK IS LOVE billboard.
3. **The garage goes past**, unnamed, with the door shut and nobody saying a word.

## Calls made in this spec

**Story and staging.**

1. **The enemies are real estate.** Somebody is subdividing the new planet before it is finished. It sets up Diego's
   line about God.
2. **Kurt says four words** in the whole chapter. Everything else is the chord.
3. **Diego leads on the map**, in front, until Kurt kneels.
4. **Nobody can fail a landmark**, and letting one go is a choice with its own result in Chapter 10.
5. **The hydrant put itself back.** Chapter 10 needs it.
6. **The bounty is $1,399**, one dollar under the pothole.
7. **Shannon leaves the morning after**, not on the battlefield, so the shoulder has one night with everybody on it. She
   takes an escape pod, because the shuttle stays on Kurt's back.
8. **The LATE FEE has no amount.**
9. **Phoenix looks away when the page is missing.** It is the only hint of who tore it.
10. **The band wins sixty dollars at the VFW and drinks it.**

**Systems.**

11. **Slowest first** is the rule of the whole core, so the boss is not the first time the player meets it.
12. **Hitting Kurt never lowers PLANET.** It costs his bar, that round's COMMUNE and a turn. One bar, one meaning.
13. **The four parts are free**, so no one runs out of AMP being gentle.
14. **Chapter 6's damage carries over, up to 1,500.** A player who hit him hard then has less room now.
15. **The dirge falls with every part**, so playing well is also the defense.
16. **The mix follows what the band did last round.** David is listening.
17. **New names:** Survey Stake, For Sale Sign, Porch Light, the Model Home, Minnesota Estates, the Television, the Meat
    Raffle. None is a real person's or a real company's.

## Defaults used

- The bible's sidequest open question 3: PUT IT BACK and THE VFW are tabs.
- The bible's Mystery 7-inch line, as written.
- `docs/PROGRESSION.md` as written for REST, SYNTH tier 2 and the marks' pace.
- The brief as written for the boss's win and loss, the VFW's beats and the mix's numbers.

## Bible and roadmap changes the build makes

- **Roadmap:** Chapter 8's status; the built columns for the slow beat, Kurt as the vehicle, win by matching, the strip,
  the travel music, the tooth-radio; the ledger rows below; Chapter 9's stub.
- **Bible:** sidequest open question 2 closed (the VFW is never required); the landmarks and what each is in Chapter
  10; the poster's amount; Mike VI; the second newsreel, neighbor and bird; the tenth regular; cover 8; when Shannon
  leaves.
- **`docs/chapters/CH08_BRIEF.md`:** the Model Home, slowest first, who gets which part.
- **`docs/chapters/CH10_BRIEF.md`:** a table of the landmarks, down and let go.
- **`docs/PROGRESSION.md`:** the numbers for the four moves, and Mark III's cost.

## What later chapters read

| State | Written | Read |
|---|---|---|
| `vars.ch08_set` | PUT IT BACK | Ch 10: the map |
| `flags.ch08_kneel`; the shoulder, the shuttle on his back | CS8-09 | Ch 9 on: the vehicle. Ch 10: the camp. Ch 11: the hatch in his chest |
| `flags.ch08_shannonGone`, `matchbook` | CS8-12 | Ch 9 to 11: she is a voice on the radio |
| `wanted_poster` | CS8-08 | every corkboard after |
| `flags.metDavid` (optional) | CS8-14 | Ch 11: the last postcard. Ch 12: the airlock |
| the mix strip | the VFW | Ch 12: David's row |
| the torn page; the feed | CS8-15 | Ch 9: the clipping |
| `slow_beat` and its input | the boss | Ch 10: the pour |
| `ch08_travel` and its open slots | CS8-10 | Ch 9 to 12: a part each |
| `vars.lyrics.ch8`, `vars.merch.ch8`, `credit_ch08`, `flags.mike6`, `flags.cop8`, `flags.ch08_bird`, `sticker_vfw` | the chapter | their threads |
| $0, and a ham | CS8-14 | Ch 9 opens on it |
