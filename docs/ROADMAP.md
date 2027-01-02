# Roadmap: the whole game

The plan for building all twelve chapters. `docs/STORY_BIBLE.md` says what happens. This says in what order it
gets built, what each chapter needs from the engine, and what has to be remembered from one chapter to the next.

## Where things stand

- **Shipped:** Chapter 1, "Coagulation". Pod bay to the rubble of Palmer's, about 70 minutes. It ends on
  `flags.ch1Complete`, a save, and the next chapter.
- **Shipped:** Chapter 2, "Gig in the Potato Belt". The morning after to the potato in the cup holder, about 65
  minutes. It ends on `flags.ch2Complete`, a save, and the next chapter. The band is four.
- **In place:** Foundations (below).
- **Shipped:** Chapter 3, "The Merch Table Incident / Eat the Rich (Literally)", from its spec,
  `docs/chapters/CH03_DESIGN.md`. The van at the Library to the armchair in the apartment: the Library, the
  midpoint save in the van, then the mansion. It ends on `flags.ch3Complete`, a save, and the next
  chapter. The band is four again: Sticky in, Warner out. Shannon and Pete live in the apartment.
- **Shipped:** Chapter 4, "Battle of the Bands", from its spec, `docs/chapters/CH04_DESIGN.md`. The apartment
  to the guitar case: the Strip, the kitchen where the player is Bajonka, the grounds, the opening round against
  the poopoopeepee man and the save after it, then the lot, the final against Alibi's band and THE FINGER, the
  night at home and the stinger. It ends on `flags.ch4Complete` and `flags.embargo`, a save, and the next
  chapter.
- **Shipped:** Chapter 5, "The Acoustic Embargo", from its spec, `docs/chapters/CH05_DESIGN.md`. Day 14 to Day 31: the
  harvest, the Cold War, the Sanctuary, the puddle run, Phoenix going Cyan, the audit and the save after it, then
  sprint planning, the stairs, the stand-up, the grievance, the Osmium Dozen, Pete at the window, the last minute and
  the chord. It ends on `flags.ch5Complete`, a save, and the next chapter, with the room leaning. RIFF is
  back.
- **Shipped:** Chapter 6, "Planets Collide", from its spec, `docs/chapters/CH06_DESIGN.md`. Day 31, leaning, to the end
  of Disc 1: the stairs, the Claims Adjuster, the roof, the Sludge Duel, INTERMISSION and the asteroid. It ends on
  `flags.ch6Complete` and `flags.disc2`, a save, and the next chapter. The band is four, with no guitar, no
  van, no planet and no money.
- **Shipped:** Chapter 7, "The Luthier of Debris", from its spec, `docs/chapters/CH07_DESIGN.md`. The first chapter of Disc 2:
  the newsreel, the debris field, the first clause and the bridges, the lane, LOST AND FOUND, the forge and the first
  pedal, the armory, the four notes, SCENE STUDY, the Repo-Mech and the Hubcap Guitar, the shuttle and READ. It ends on
  `flags.ch7Complete`, a save, and the next chapter. The band is four with a guitar, Shannon is aboard, and there
  is no money.
- **Shipped:** Chapter 8, "The Golem's Grief", from its spec, `docs/chapters/CH08_DESIGN.md`: the second newsreel, the debris
  core with Diego in front, the seven landmarks, the Model Home, Sludge Duel II, the wanted poster, the kneel, the sky with Kurt as the
  vehicle, his shoulder, the VFW and the mix, Shannon leaving, and the feed. It ends on `flags.ch8Complete`, a save, and the next chapter.
  The band is four, on Kurt. Shannon is a frequency on a matchbook, and there is no money.
- **Shipped:** Chapter 9, "Planet California", from its spec, `docs/chapters/CH09_DESIGN.md`: the third newsreel, the boulevard, the
  mall and the glass, the lower level (the first mall, still open under the new one), the basement circuit with Kool Thing, UNIT 3, the four bolts, the Tower's lobby and the ribbon, floor 37, Dad, the
  clipping, the roof, the billboard, the count, and the first invoice. It ends on `flags.ch9Complete`, a save, and the next chapter. The band is
  four, on Kurt's shoulder, with a billboard docked against it and no money. **Next:** Chapter 10, "Because They Suck", from its brief,
  when Lucky says go.
- **In the shipped chapters:** two optional sidequest pieces, the tab on the hydrant flyer (Chapter 1) and VALET
  (Chapter 2). Both are built. They are described in the Chapter 1 and Chapter 2 briefs, under "Sidequests".
- **Owed:** the backfill. Lucky picked twenty-six whole-game systems after Chapter 6 shipped, and the six shipped chapters
  owe each of them something. See "Whole-game systems". The counters are in (`src/engine/Stats.js`), and so are the LEDGER page, ringing, the click track, the second tell, the closed exits, Phoenix's count, the words that stay where they land, and the ZINE page with Issues 1 to 6 of Δ TRANSMISSION (every Disc 1 act and gig, and Brian's letters from Issue 2), van talk on the two drives Disc 1 has, the COVER slot with the five covers of Chapters 2 to 6, the band's merch table at the Fest in Chapter 4 (Chapters 5 and 6 have no gig and no crowd, so no table), the band photo at the end of each of the six chapters, on the save pages and in the title screen's lineup, Mikes I to IV, the pit in the one Disc 1 fight with a CROWD meter, the lyric sheet for Chapters 1 to 5, a cop to spot in each of the six chapters, with the fight in Lot C, a record bin in each of the six chapters, the longbox with the covers of Issues 1 to 6, and the setlist on a paper plate before four Disc 1 gigs. Second pressing is built last, after Fest II.
- **Target:** two discs of six chapters, about nine hours each by the bible's own estimate. That number is a
  ceiling, not a promise. See "Cutting" at the bottom.

## The shape of the game

| Ch | Title | Source | Length | Party | Boss | Size |
|---|---|---|---|---|---|---|
| 1 | Coagulation | Episode 0 | 70 min | Lucky, Phoenix, Brian, Ryan | The Set at Palmer's | shipped |
| 2 | Gig in the Potato Belt | Issue 1 | 1.5 h | Lucky, Phoenix, Diego, Warner | Riot Drones, "The Riot Solo" | M |
| 3 | The Merch Table Incident / Eat the Rich | Issues 2 and 3 | 2 h | + Sticky, minus Warner | The Great Tuber; the Reinforced Dome | XL |
| 4 | Battle of the Bands | Issue 4 + new | 1.75 h | Lucky, Phoenix, Diego, Sticky; Bajonka playable | The poopoopeepee man; Alibi's band, then the Judges' Table | L |
| 5 | The Acoustic Embargo | Issues 5 and 6 | 1.5 h | same; Phoenix solo; Sticky solo | Kevin (The Audit); the Osmium Dozen | shipped |
| 6 | Planets Collide | Planets Collide | 1 h | Lucky, Phoenix, Diego, Sticky | The Claims Adjuster; Kurt (unwinnable) | shipped |
| 7 | The Luthier of Debris | Grand Finale + new | 1.5 h | Lucky with no guitar; Shannon guest | Repo-Mech and Salvage Swarm | L |
| 8 | The Golem's Grief | new | 1.5 h | Diego leads | Sludge Duel II | M |
| 9 | Planet California | new | 2 h | Lucky, Phoenix, Diego, Sticky | Dad, "Quarterly Performance Review" | L |
| 10 | Because They Suck | new | 2 h | + Alibi guest | Brian; the Retention Unit; the rider | XL |
| 11 | The Epstein Protocol | Grand Finale | 2 h | Bajonka solo, then the band without Diego; Sledge guest | P.E.T.E.; MIC CHECK side quest | XL |
| 12 | The Elephant in the Room | Grand Finale | 1.5 h | Lucky on voice, Phoenix, STICKY-R, Diego, David | Darnell Trunk, three phases | L |

Size is relative effort: how many new systems and bespoke scenes the chapter needs, not how long it plays.

## Foundations (in place)

What every chapter after the first stands on. Details are in `docs/ARCHITECTURE.md`, sections 6.1 and 6.2.

1. **Chapter boundaries.** `src/engine/Chapters.js` is the one table: each chapter's complete flag and entry
   script. A chapter ends by walking into the next one, with no title screen between. CONTINUE on a save with
   `flags.ch1Complete` runs `ch02_start`, one with `flags.ch2Complete` runs
   `ch03_start`, and so on up to `flags.ch6Complete` and `ch07_start`. A chapter that is not built yet has a stub
   there: the chapter card and TO BE CONTINUED, then the title.
2. **Save versioning.** The save is `version: 2`. `migrateSave` steps an older save up on load. An old save is
   never refused. `tests/fixtures/save_ch1_end_v1.json` is a real version 1 save from the end of Chapter 1.
3. **A way to start anywhere.** `tests/fixtures/chNN_start.json`, one per chapter start, built from a real
   playthrough save by `node tests/fixtures/make.mjs`. Tests load it with `__slime.loadSave`.
4. **Naming.** Chapter 1's data uses the `ep0_` prefix. From Chapter 2 on use `ch02_`, `ch03_` and so on for
   maps, scripts, NPC files, encounters, battle-script keys and songs.
5. **Scripted battles by chapter.** `src/engine/battle/scripts/` holds one module per chapter and an index.
6. **Tests by chapter.** `npm test -- --chapter 2` runs the fast tests, the build, the Foundations test, the gear
   check and that chapter's suites. The full run stays the gate for a merge.
7. **The crowd bank.** `vars.crowdBank` counts the crowd at every gig. Chapter 1 banks 40 at Zerkel Pit and 40 at
   Palmer's. The ending pays it out (see Chapter 12).
8. **The Pothole Invoice.** A key item. Phoenix's pothole line hands it over in the alley. It rides in the
   inventory to the credits.
9. **`docs/chapters/`.** One brief and one design spec per chapter live here.
10. **Progression groundwork.** From `docs/PROGRESSION.md`: the level 5 riff is Headache, `xpTable` runs to 50,
    stats grow past level 8 on the late rates, members carry `chops` (jammies, on screen), `nodes` and `breath`, the state carries
    `words`, `stickers` and `scrap`, and equipment has INSTRUMENT, RIG, WEAR and a sticker slot.
11. **Onboarding.** The beige onboarding window: `window: "tip"` on a `say`, `tip` on a `give`, and
    `toast(text, { tip: true })` in a battle script. Every tutorial and how-to line uses it until the Chapter 12
    load-in. Characters' lines never do. See the bible, "Lucky and the fourth wall".

## Systems, and the chapter that first needs each

Build a system in the chapter that first needs it, and build it to be reused. Do not build ahead.

| System | First needed | Used again |
|---|---|---|
| Beat-timed input in battle (a visible beat, a timing window) | Ch 2, the crash cymbal | Ch 4, Ch 8 (slow beat), Ch 9 (count-in), Ch 10, Ch 12 |
| Bespoke minigame scenes (like `FreefallScene`) | Ch 2, zero-gravity parking | Ch 3 networking, Ch 5 paperwork, Ch 12 ROLL |
| Vehicle travel between locations | Ch 2, the space-van | Ch 8 on: Kurt is the vehicle; Ch 9: the billboard |
| Party members who start a fight unavailable and are rallied | Ch 2, HIDING and CONFUSED | Ch 6 REVERENT |
| Field statuses from the map (MELTING) | Ch 2 | Ch 5 puddle form |
| Puddle Lucky (gap tiles, [Pour], a scan that sweeps the floor) | Ch 5 | any map with a gap |
| Actions with a price (`loud` on an option, an entity or an exit) | Ch 5 | any map with a meter |
| Talk that does not stop the player (`chatter`, a live text box) | Ch 5, the hall | any map |
| A hand of cards in place of the command window | Ch 5, the audit | Ch 7 Terms and Conditions |
| A rhythm fight with no sound (the silent bar: an arrow under each accent, a word in place of HP) | Ch 5, the Osmium Dozen | Ch 9 (count-in), Ch 11 (STICKY-R) |
| A form filled in by hand, with one part in the real Options menu | Ch 5, the grievance | Ch 7 Terms and Conditions |
| One command that comes back inside a scene (`commandWindow` with `unlock`) | Ch 5, the chord | Ch 7, no guitar |
| A shot that leans (`camera.tilt`) | Ch 5, Day 31 | Ch 6 |
| A floor that leans, on the map and in a fight (`lean`) | Ch 6, the stairs | any map; not needed again |
| A deductible (the first n of every hit does nothing) | Ch 6, the Claims Adjuster | |
| A deadline on the HUD (eviction clock) | Ch 2, shown; Ch 3, live | Ch 4, Ch 5 |
| A map-wide NOISE meter that punishes loud actions | Ch 3, the Library | Ch 5, the Panopticon; Ch 5 Osmium Dozen |
| TALK (Diego's command; a dialogue tree as an attack) | Ch 3 | Ch 4 "Which greats?"; Ch 8 COMMUNE; gone in Ch 11 |
| Enemy that grows when attacked | Ch 3, the Great Tuber | |
| The 13-step grid (Sticky's riff in thirteen: the player confirms on the five accents) | Ch 3, THE SPILL | Ch 4, Ch 10, Ch 11 (STICKY-R), Ch 12 |
| A timer bar racing a shield bar | Ch 3, the Dome | Ch 5 embargo clock |
| A defensive press (a dodge on an enemy's hit, judged on the beat) | Ch 4, the opening round | any fight with a dodge |
| Off the grid (a dodge on Sticky's accents, not on the enemy's four) | Ch 4, the final | any fight against a band on a 4/4 grid |
| Solo-character chapters with their own verbs | Ch 4, Bajonka | Ch 5 Phoenix and Sticky; Ch 11 Bajonka |
| A swung timing window (the hit sits late, on the back third of the beat) | Ch 4, the poopoopeepee man | Ch 10, Alibi plays late |
| A bar in place of enemy HP | Ch 3, the Great Tuber (INSECURITY) | Ch 4, the poopoopeepee man (IMMINENT) |
| A list the player can keep asking for or cut off | Ch 4, the poopoopeepee man | |
| A boss with no HP (a meter you fill by playing wrong) | Ch 4, THE FINGER | Ch 8 |
| Locked commands, each with its reason (RIFF greyed out) | Ch 3, SHUSHED and BAIL | Ch 4 stinger, Ch 5, Ch 7, Ch 9 beam |
| Form toggle (Cyan Phoenix) | Ch 5 | Disc 2 |
| A fight that cannot be won, with honest numbers (`unmoved`, a bar the script owns, one last command) | Ch 6 | Ch 8, Sludge Duel II |
| Disc flip: INTERMISSION, fake cartridge card, save relabel | Ch 6 | every save row after |
| Terms and Conditions (build attacks from a word bank; Breath) | Ch 7 | every chapter; Ch 12 |
| [Shout]: a clause that is a bridge | Ch 7 | any map with a gap |
| SCRAP, WELD, pedals and the board | Ch 7 | Ch 8 to 12 |
| READ on the save prompt (Bajonka's clipboard has pages) | Ch 7 | Ch 10, the rider |
| Win by matching, lose by damage | Ch 8 | |
| A mix: one bandmate up and one down each round (`mix`, `src/ui/MixStrip.js`) | Ch 8, the VFW | Ch 12, David's MIX |
| A map that is the player's vehicle, with a button to get off (`playerSheet`, `onConfirm`) | Ch 8, the sky | every chapter after |
| Balloons that cover the UI and must be slapped (`src/engine/battle/Balloon.js`, `src/ui/BalloonView.js`) | Ch 9, Dad (the pod-bay slap from Ch 1, grown up) | |
| The command window on the map, taken away and given back (`rollcall`, `src/ui/RollCall.js`) | Ch 9, the roof | |
| The count-in as a press (`count`, `src/ui/CountIn.js`) | Ch 9, the roof, and Lucky's COUNT IN in any fight | Ch 10, CALL THE CHANGE |
| A short set: presses on the beat with no fight around them (`shortset`, `src/ui/ShortSet.js`) | Ch 9, the first two basements | |
| Gear lent for one fight (`vars.ch09_demo`) | Ch 9, the glass at the mall | |
| Somebody who walks beside Lucky (`"behavior": "heel"`) | Ch 9, the units | |
| Invoices debited on screen (`moneyTick` with `by`) | Ch 9 stinger, and REARRANGEMENT at any save after it | Ch 10 MISSED CUE |
| CALL THE CHANGE (Lucky sets the meter each round) | Ch 10 | Ch 12 |
| A guest party member with a fixed kit | Ch 10, Alibi | Ch 11, Sledge; Ch 12, David |
| A person you cannot attack | Ch 10, the rider | |
| The BAJONKA command (Lucky's cancel key; one page a call, initialed at a save point) | Ch 3, the stacks | every chapter; Ch 9 the beam; Ch 10 the rider |
| A summon (SPOUSAL PRIVILEGE) | Ch 10, one branch | Ch 11, Ch 12 |
| Lucky "clear": no color, no crits, flat count-ins | Ch 11 | Ch 12 until Phase 3 |
| Postcards at save points | Ch 11 | |
| Optional side quest with its own hub | Ch 11, MIC CHECK | |
| A boss phase solved in the options menu or by a drag | Ch 12 | |
| The onboarding window (beige tips) | Ch 1 (built) | every chapter's tutorials; Ch 9 Dad's balloons; Ch 12 David's tips |
| Win sting variants (4/4, 13/8 once, slap to cancel, 13/8 for good, none) | Ch 2 | Ch 3, Ch 5, Ch 10, Ch 12 |
| A first line on load after a game over | Ch 2 | Ch 11 (Phoenix says it) |
| A key item named from a battle number (312 (DAMAGE)) | Ch 2 | Ch 3 rent, Ch 12 fuel |

### Whole-game systems

The twenty-six things in the bible's "The whole game". Each is built once and then fed by every chapter. Chapters 1 to 6
shipped before them, so those chapters owe each one something. That work is one pull request of its own, the
backfill, and it waits for Lucky's go like a chapter does.

| Thing | Needs | Chapters 1 to 6 owe | Chapters 7 to 12 |
|---|---|---|---|
| The lyric sheet | built: `{"lyric": n}`, a notebook page with the chapter's three lines (`src/data/lyrics.json`), `vars.lyrics.ch<n>`, and a Lyrics row on the pause menu | built for Chapters 1 to 5 with Lucky's lines; Chapter 6 waits for its lines | one scene each; built for Ch 7; Ch 11's is blank; Ch 12 sings them |
| The setlist | a paper-plate page before a gig; three or four songs in the player's order; a round modifier per song; Lucky's seven titles | Palmer's, the Barn, the Side Stage, the Main Stage | every gig |
| Van talk | `chatter` with `once` (`src/engine/Chatter.js`); the van maps, when the band is in them | two talks each on the drives that exist: `ch02_van` in orbit after the barn (the bench, the wheel), `ch03_van` the next night (the cheese pump, the floor). Chapters 4 to 6 have no drive | Kurt's shoulder from Ch 8 |
| Covers | a COVER slot on the band (`src/engine/Covers.js`, `vars.covers`, `vars.cover`); one riff per boss or rival, marked `cover` in `riffs.json`; a COVER row on the clipboard at a save | built: SIREN, SHHHH, SWING, AUDIT, DEDUCTIBLE | Ch 7 gives REPOSSESS (built), and Ch 10 gives one |
| The pedalboard | built: `src/engine/Weld.js`, `src/ui/WeldPage.js`, `src/data/circuits.json`; WELD on the clipboard while Sticky is in the band; thirteen circuits, three spaces, order on the board | nothing | Ch 7 on: more parts, and a mark a chapter. Mark II has a second sticker slot (built) |
| The zine (Δ TRANSMISSION) | a ZINE page on the pause menu (`src/ui/ZinePage.js`); `src/data/zine.json`, an issue a chapter: one review per enemy id, a show review per gig in three grades, the letters; `vars.zine` (`src/engine/Zine.js`) | reviews for the 76 enemies that are not dev-room ones, and every gig; Brian's letters from Ch 2. Issues 1 to 6 are written: all 76 acts, ten gigs, five letters | an issue each; Issue 7 is written; Ch 8's has a page torn out |
| Dad reads the numbers | counters under `vars.stats` | the counters, running | built: Ch 9's Dad reads them (`src/engine/battle/scripts/ch09.js`); the credits can too |
| Kurt's riff grows | song stems that can be switched on by flag | nothing | one part a chapter, Ch 7 to 12. Built: the four notes (`ch07_four_notes`), the drone (`ch08_travel`), the count-in (`ch09_travel`) |
| Clauses you can stand on | built: a map's `gaps` (`src/engine/Clause.js`) and the word bank (`src/data/terms.json`) | nothing | Ch 7, and any map with a gap |
| The merch table | a three-way `choice` that writes `vars.merch[n]`; a crowd sprite layer per design | Ch 4 has the table (`ch04_band_table`, on the grounds) and Lot C wears the pick; Ch 5 and 6 have no gig | one design each; Ch 12's crowd wears them all |
| The ledger | a LEDGER page on the band agreement; `vars.stats` dollars, by line | every dollar earned and spent, logged | the invoices from Ch 9 are lines on it; the credits total it |
| The band photo | a photo per chapter end, composed from the party sprites; `by` says which stranger took it, under the print; a slot on the save row; `blackout` with a shutter | one photo each, in `src/data/photos.json`; a save from before them gets one for every chapter it finished | one each; Ch 11's has Lucky as an outline; the credits |
| The pit | `src/engine/battle/Pit.js` (`makePit`), a `stage` fx `pit` in the battle scene; requests as a toast with the riff's name; a heckler NOISE drowns out | the one Disc 1 fight with a CROWD meter, `ch04_bring_it_back` | every gig fight; Ch 11 STAGE DIVE |
| Ringing | a low-pass and a ring tone on the music bus for two or three seconds after a loud fight; a loudness flag on a battle; the earplugs the game already has | the loud fights flagged | the loud fights flagged |
| Words stay where they land | a map's `words`: word sheets as floor scenery, placed by a flag when a boss ends | DOOM, CRACK and THUD (Palmer's), SMASH (the Riot Solo), WHACK (the Great Tuber), KRRR-CRACK! (the Dome), BZZZZT twice (the poopoopeepee man, Alibi's band), KRRRRAAANNNGGGGG (the embargo, and still there in Ch 6). The Judges' Table, Kevin, the Claims Adjuster and Kurt end without one | each boss; Disc 1's letters in the Ch 7 debris |
| The shoulder | one hub map that gains an object and a line by chapter flag | none | one object and one line each |
| Newsreels | built: `{"newsreel": …}`, the game's own maps in gray with cards between, and cards that read the save's Disc 1 flags | none | one each, 7 to 12; Lucky's replies stop in 11 |
| The neighbors | none new; one NPC and one line each, and a credits line | none | six or eight faces spread over 7 to 12 |
| Spot the cop | one NPC a chapter with a choice that can start a fight; a cop enemy per disguise; `vars.stats.copsSpotted` | one cop each, and his fight | one each; Ch 11 flips it |
| The route goes around | exit-sign props on the road maps; two that stay closed (`sign_closed_l`, `sign_closed_r`) | the two closed exits on Orbital Route 4 (Ch 2), the one road Disc 1 has | signs wherever there is a road |
| Crate digging | a flip-through list UI over a bin; joke records as data, Lucky's seven among them, each with a cover that nods to its original; one keeper per bin | a bin each; Ch 1's dollar bin becomes the first | a bin each; it can hold the chapter's LINER NOTES credit |
| Blue birds early | one bird sprite; one examine line a chapter | none | one bird each in 7 to 11, five before the Golden Throne |
| Second pressing | a new save seeded from a finished one; a remix table per fight | a remix for each fight | a remix for each fight; built last, after Fest II |
| Click track, and a second tell | two options on the pause menu; a click voice on the timing bar; a word or pattern beside each HUD color | both work in every built fight | nothing more; new colors get a tell when they are added |
| The Mikes | `flags.mike1` to `mike8` and the count in `vars.mikes`; a name on a speaker (`mike_i` to `mike_viii`); a ninth behind `vars.mikes == 8` | Mikes I to IV, in Chapters 1 to 4 (Chapters 5 and 6 have nobody minor to be one) | Mike V, with the minutes, on the shuttle (built); Mikes VI to VIII; the ninth, named and never drawn |
| The four-track | built: a song maker on the title menu, `src/engine/FourTrack.js`; a sequencer channel with a bar of its own | built: on the title menu | nothing more |
| The handbook's secrets | built: the `dial` and `knock` commands, the save run, the machine's clock, heard songs, an item that sends an enemy away (`src/engine/Secrets.js`, `docs/MANUAL_SECRETS_DESIGN.md`) | built: the form number and the thirteen knock on the Blue Line (Ch 1), Section 13 at any save point, 8:51 in Options, the price gun and JUKEBOX on the title, the special order at Extreme Noise (Ch 1) | the claim and Mike IX, with the chapter that places Mike VIII; the special order's answer at Greg's case in Ch 12 |
| The longbox | a menu page of covers; one cover as ASCII art per chapter | six covers, issues 1 to 6 | one cover each, issues 7 to 12. Issues 7 to 9 are drawn |
| Phoenix's count | a counter on every `say` of Phoenix's that opens "My brain thinks" | the count, running; the shipped lines counted from the data | the credits; "I think": 1 |
| Zerkel Pit PunX Fest II | a bill screen; every act's fight callable outside its chapter; the lot as a map | nothing, if act fights stay self-contained | after the Ch 12 credits |

Lucky also picked one thing for each of Chapters 8 to 12. Each is in its chapter's brief and goes into that chapter's spec: the tooth-radio and the poster (8), try before you can't buy (9), FREEZING (10), the cell block (11), the gallery (12).

### Sidequest systems

| Thing | First needed | Notes |
|---|---|---|
| A key item given from a `choice` on an interactable | Ch 1, the tab | exists |
| A `variant` on `{"scene": "parking"}` | Ch 2, VALET | exists |
| The TABS page on the pause menu | the first chapter that takes the frame | a list of key items of one kind, with a strike-through state |
| A strip below the battle frame | Ch 8, the VFW | exists (`src/ui/MixStrip.js`). Chapter 12 needs it for David's row |
| A verb with a decibel cost in the field | Ch 5, NO. | the PANOPTICON meter already charges every action |

### Fourth-wall systems

- The onboarding window and tip toasts exist (Chapter 1: `window: "tip"`, `give.tip`, `toast(text, { tip: true })`). They stay beige until the Chapter 12 load-in, where every tip becomes David's.
- Win sting variants: 4/4, a one-off 13/8, a permanent 13/8 behind `flags.sting138`, a slap-to-cancel window in Chapter 5, and none after Trunk.
- `vars.bestSwing`, written by the Riot Solo; key item 312 (DAMAGE) named from it.
- `vars.breakups`, the game-over count; a first-line hook on load after a game over.
- Puddle Lucky under a text box: the scan does not read the floor behind a live one (Chapter 5, built).
- An Options row, NOTARIZE, greyed, there only while the grievance is open (Chapter 5, built).
- The cartridge card as a debris pickup that seeds the word bank, and Trunk's immunity to one clause.
- The last card's edit.

Carry-over ledger rows (below): `vars.bestSwing` (Ch 2 → Ch 3, Ch 12), `vars.breakups` (any → Ch 11), `flags.sting138` (Ch 10 → end), the cartridge clause (Ch 7 → Ch 12).

## The chapters

Each chapter's brief, `docs/chapters/CHxx_BRIEF.md`, has its build plan under "Build plan": what is new to build,
what it reads from earlier chapters, what it plants for later ones, and what Lucky still has to decide. The
brief also holds the beats, the sidequests and the gags, so a chapter is planned from one file.

| Ch | Title | Status |
|---|---|---|
| 1 | Coagulation (VERTICAL SLICE) | Shipped |
| 2 | Gig in the Potato Belt | Shipped |
| 3 | The Merch Table Incident / Eat the Rich (Literally) | Shipped |
| 4 | Battle of the Bands | Shipped |
| 5 | The Acoustic Embargo (Days 14–30) | Shipped |
| 6 | Planets Collide (MIDPOINT) | Shipped |
| 7 | The Luthier of Debris | Shipped |
| 8 | The Golem's Grief (Sludge Duel II) | Shipped |
| 9 | Planet California | Shipped |
| 10 | Because They Suck |  |
| 11 | The Epstein Protocol |  |
| 12 | The Elephant in the Room |  |

## Carry-over ledger

What one chapter writes and a later one reads. Add a row whenever a chapter creates state a later chapter needs.

| State | Written | Read | Notes |
|---|---|---|---|
| `flags.ch1Complete` | Ch 1 end | `Chapters.js` | CONTINUE starts `ch02_start` |
| `vars.quitResponse` (0 RAGE, 1 PLEAD, 2 JOKE) | Ch 1 | Ch 2 | Phoenix remembers which one, once |
| `flags.eternityChoice`, `flags.letGo` | Ch 1, THE SET | Ch 10 (optional line at the fence) | |
| `vars.zerkelChoice`, `flags.zerkelLetGo` | Ch 1 | Ch 10 (optional) | Lucky let it go either way |
| `vars.billboardsTagged` | Ch 1 freefall | Ch 9 (optional) | |
| Pothole Invoice (key item) | Ch 1, the alley | every chapter; Ch 8 adds LATE FEE; post-credits adds a surcharge | never payable, never leaves |
| Fare Citation (key item, optional) | Ch 1, the Blue Line (taking the ticket) | nothing yet | never payable, never leaves; a second ticket is `flags.fareTicket_c`, not a second item |
| Zerkel Pit Tape (key item, optional) | Ch 1, Extreme Noise on the gig night | nothing after Ch 1 | the band's own live tape, bought for $3; SIDE A is cut |
| Mystery 7-inch (key item, optional) | Ch 1, the Completist | nothing yet | |
| Tinny Ride Cymbal | Ch 1 | Ch 6 (saved), Ch 10 (hung on the wire) | never pays off mechanically, on purpose |
| `vars.crowdBank` | every gig: Ch 1 banks 80 (Zerkel Pit 40, Palmer's 40); Ch 2 banks 40 to 60 (the set, by how much of it was on the crash); Ch 3 banks 20 to 40 at the Library set (140 to 180 after it); Ch 4 banks at the opening round, the lot and THE FINGER (40 to 60) | Ch 12 Phase 3 | |
| Raw Cosmic Potatoes (key item) | Ch 2, the dock | Ch 3 (the merch; accessioned at the dock) | VANGUARD PROPERTY; the door money. Gone after Ch 3 |
| Eviction Warning (key item), `flags.evictionWarned`, `vars.deadlineLabel` / `deadlineValue` | Ch 2, orbit | Ch 3 (the clock goes live, then FINALIZED) | the tag reads EVICTION: PENDING until the merch table |
| Warner in the party (pinned to Lucky's level, no jammies) | Ch 2, the door | Ch 3 (he leaves at the dock) | |
| `flags.bajonkaSummon`, `flags.bajonkaTaught`, `flags.bajonkaUsed` | Ch 2, the dock; Ch 3, the first fight with the legend; the first call | the legend on Lucky's window, every chapter; Ch 9 (the beam grays it); Ch 10 (the rider) | |
| `vars.bajonkaPages`, `vars.bajonkaLog`, `flags.bajonkaPageDue`, `flags.bajonkaPageSeen` | every call; every save point | every save point; Ch 7 (READ); Ch 10 (the rider) | a page must be initialed before the next call |
| `flags.clipboardSlapped` | Ch 2, the dock | Ch 3 (signed blind), Ch 7 (read) | [Read it] is on the prompt, gray |
| The word SQUELCH (`state.words`) | Ch 2, the descent | every chapter | |
| GUITAR SWING (`flags.guitarSwing`) | Ch 2, the Riot Solo | every chapter with a drummer on stage | |
| The POTATO BELT sticker, The Mohawk | Ch 2, the barn and the door | every chapter until the collision takes what is not worn | |
| `flags.tollClipped`, `flags.bajonkaParked`, `vars.parkTries` | Ch 2, the road | optional lines later | |
| Tab (NO) (key item `no_tab`, `flags.noTabTaken`; optional) | Ch 1, the hydrant; or Ch 5, the stairwell | Ch 5, Ch 9 (the line under the billboard), Ch 10 (the hydrant) | never leaves; see the bible, "Sidequests" |
| `flags.ch02_valetDone`, `flags.bajonkaValet`, `vars.valetTries`, the MY OTHER VAN IS A COMBINE sticker | Ch 2, the trench (VALET) | Ch 2 (the belt) | VALIDATION is cut |
| `flags.parkSkipSeen` | the first parking Bajonka is offered | Ch 2 (VALET: the skip line is not said again) | there is no third parking |
| `flags.metDavid` | Ch 8, the VFW (optional) | Ch 11 (the last postcard), Ch 12 (the airlock) | default: not met |
| `smfos.settings` (TIMING, volumes, text speed) and `smfos.meta` | Ch 2, Options | every later rhythm system | kept on the machine, outside the save |
| Little Guy (key item), `flags.littleGuy`, `flags.littleGuyFound` | Ch 3, under the sci-fi shelves; the cup holder | the cup holder to the end; Ch 11 goes with Diego | |
| Contractor Waiver (key item), `flags.ch03_signedBlind` | Ch 3, the stage edge | Ch 7 (Lucky reads every page, and section 4A) | signed unread; the briefcase is gone by the end of Ch 3 |
| `flags.warnerLeft` | Ch 3, the dock | every later apartment scene; Ch 8 (Duluth) | the band is three until Sticky |
| `flags.talkUnlocked`, Diego's TALK nodes | Ch 3, the first whisper | Ch 4 ("Which greats?"); Ch 8 (COMMUNE); gone in Ch 11 | |
| The word WHACK | Ch 3, the merch | every chapter | |
| `vars.alibiNotes` (0 to 13) | Ch 3, the set | Ch 4 (his ledger); Ch 10 | |
| Folding Table (key item) | Ch 3, the Library of Things | Ch 7 (the debris) | still on Warner's card |
| OVERDUE: `flags.ch03_overdueDone`, `flags.ch03_overdueCaught`, the Library Late Fee (key item, if caught) | Ch 3, the stacks | PAST DUE | optional |
| `credit_ch01`, `credit_ch02`, `credit_ch03` (key items, optional) | Ch 3, the local-music shelf | LINER NOTES; Ch 12 | |
| The SHHHH and WE ARE ALL SLIME stickers (optional) | Ch 3, OVERDUE; Young Adult | every chapter | |
| What the annex lent (Dewey Decimator, Reference Bass, Card Catalog Cab, Studded Cardigan) | Ch 3, the Library of Things | every chapter until the collision takes what is not worn | |
| `flags.ch03_thickSeen`, `vars.contractPages` | Ch 3, a save point | Ch 7 (READ); Ch 10 (the rider) | |
| `flags.ch03_boardCracked` | Ch 3, Alibi's entrance | Ch 11, if the band comes back this way | |
| `flags.ch03_tuberFlawless`, `flags.ch03_tomatoTalked`, `vars.ch03_shushes` | Ch 3, along the way | optional lines later | |
| The jammy name on screen | Ch 3 | every chapter | the save field stays `chops` |
| Sticky in the party, with his jammies and nodes | Ch 3, the case in the van | every chapter; Ch 4 (the grid against a 4/4 band) | |
| The grid, `flags.gridTaught` | Ch 3, THE SPILL | Ch 4, Ch 10, Ch 11, Ch 12 | |
| `flags.sting138Once`, `flags.stingWentBack` | Ch 3, THE SPILL and the win after it | Ch 10 (thirteen for good) | |
| `flags.splatter` and the four Syncs | Ch 3, the inner truth | every chapter | |
| The Black Turtleneck, on Phoenix and Diego | Ch 3, the van | until the player changes it, or the collision takes what is not worn | Lucky's comes off at the curtain |
| The Red Strat at ATK +9, `flags.ch03_tinkered` | Ch 3, TINKER at a save point | every chapter; TINKER comes back once a chapter | |
| THE TRUNK FUND (key item) | Ch 3, the hors d'oeuvres table | Ch 11 and Ch 12 (Trunk) | a seed; nothing reads it before then |
| `flags.shannonRescued`; Shannon and Pete in the apartment | Ch 3, the vacuum and the stinger | Ch 4 opens there; Shannon is an NPC through Ch 8 | |
| `flags.ch03_mopSeen` | Ch 3, the vacuum | Pete's brother; the flashback in Ch 5 plays either way | |
| `flags.rentPaid`, Rent Receipt (key item), `vars.deadlineLabel` RENT DUE, `vars.deadlineValue` 30 DAYS | Ch 3, rent | Ch 4 (EVICTION IN 24 HOURS) | broke: $4 at most |
| `flags.ch03_saidSynergy`, `vars.ch03_roi` | Ch 3, the hall; the networking scene | optional lines later | |
| `flags.ch03_smallPlatesDone`, the tabs held | Ch 3, SMALL PLATES; the boards | the TABS page | optional |
| The XXX-666 | Ch 4 seen, Ch 5 slip, Ch 10 burnt out | Ch 11 STICKY-R | thirteenth of a baker's dozen |
| Greg's bass | Ch 4 | Ch 12 | it is a rascal |
| How far down the list the player got (0 to 8) | Ch 4, the opening round | Ch 10 ("You asked." / "All eight.") | all eight also awards the ONE OF THE GREATS sticker |
| The poopoopeepee man's first band (two session players) | Ch 4 | Ch 10 (the gift-shop register) | same Earl, new band |
| PONCHO (WEAR) | Ch 4 | any | never needed |
| `flags.embargo`, EMBARGO TERMS (key item), `vars.deadlineLabel` EMBARGO, DAY 1 / 30 | Ch 4, the guitar case | Ch 5 | RIFF is gray in every fight, "The contract." |
| The word BZZZZT (`state.words`) | Ch 4, the ruling | every chapter | cancels a move an enemy has started |
| PUDDLE, Lucky's story node | Ch 5, the hum | every chapter | a riff and a field verb |
| `flags.cyan`; the sheets `phoenix_cyan` and `phoenix_cyan_battle` | Ch 5, the confession | Ch 5 until the embargo lifts; Ch 7 (a toggle) | Phoenix never says "my brain thinks" while it is set |
| Noise Complaint (key item, optional), `vars.ch05_anomalies` | Ch 5, the third anomaly | PAST DUE: Ch 7, 10, 12 | $60, and it cannot be paid |
| `flags.embargo` false, EMBARGO TERMS gone | Ch 5, the chord | every chapter | RIFF is open again |
| The word KRRRRAAANNNGGGGG (`state.words`) | Ch 5, the chord | every chapter | hits everybody, and the band's AMP refills |
| Packing slip (key item): QTY 13, SHIPPED 12 | Ch 5, after the Dozen | Ch 10; Ch 11 STICKY-R | nobody says anything about it |
| `flags.ch05_readPrecedent` | Ch 5, the grievance | Ch 11: Sledge | VANGUARD v. THE FOURTH STATE |
| `flags.peteGone` | Ch 5, the window | Ch 11: the kennels | his grudge goes with him |
| `flags.ch05_saidNo`, `flags.ch05_downstairs` | Ch 5, the shelf; under the downstairs door | Ch 7, 9 and 10: the cat | optional |
| LINER NOTES credit `credit_ch05` | Ch 5, the PAPER bin | Ch 12 | optional; the bin also holds Chapter 4's if it was missed |
| `flags.ch05_slapped` | Ch 5, the win sting | Ch 10: the sting in thirteen for good | |
| Ironed Shirt (WEAR) | Ch 5, Diego | survives the collision if worn | optional |
| Kevin's clipboard; the Sanctuary | Ch 5 | Ch 6: THE DEPOSIT; the guest book | |
| $4; the apartment, tilted | Ch 5, Day 31 | Ch 6 opens on it | |
| `flags.disc2` | Ch 6, INTERMISSION | every save row after; Ch 7 ("Where's disc one?") | the row says DISC 2 where PAGE n was |
| `flags.ch06_guitarLost`, `vars.emptied_lucky_instrument` | Ch 6, the asteroid and the collision | Ch 7: no RIFF, then the hubcap guitar | the slot reads a long dash until something goes in it |
| `synth` on Phoenix | Ch 6, the collision | Ch 7: four notes; BASS riffs transposed | |
| RESOLVE, Lucky's story node | Ch 6, the last scene | every chapter | |
| `vars.ch06_dealt`, `flags.ch06_talkedKurt` | Ch 6, the Sludge Duel | Ch 8: Sludge Duel II; COMMUNE | everything the band did to him |
| `vars.ch06_lastChord` | Ch 6, ONE MORE CHORD | Ch 12, optional | the biggest number the guitar ever did |
| The pod, Shannon on its radio, Little Guy in its cup holder | Ch 6, the asteroid | Ch 7: the hub; Ch 10 | nobody saw who took it off the rack |
| The back of the cartridge card | Ch 6, INTERMISSION | Ch 7: the first page of the word bank | too fast to read |
| `flags.ch06_depositDone`, `deposit_receipt` (key item, optional) | Ch 6, THE DEPOSIT | Disc 2 mail: DEPOSIT REFUND: $0.00 | |
| `credit_ch06` (key item, optional) | Ch 6, the guest book | LINER NOTES; Ch 12 | |
| `flags.ch06_sawRecords` (optional) | Ch 6, the parapet | Ch 9 or 11, one line about Laserstein's evidence | nobody in the band mentions the sign |
| Phoenix's four notes (`four_notes`) | Ch 7, `flags.ch07_fourNotes` | Ch 8, the travel music; Ch 12, the fifth note, on a bass | |
| `flags.ch07_readIt`, READ | Ch 7, the shuttle | every save after | the help line is struck through |
| `flags.ch07_firstNo` | Ch 7 on, the last page of READ (optional) | Ch 10, the rider | a second line is on the page: ONE (1) NIGHT AS A LADY |
| `hubcap_guitar` | Ch 7, the Repo-Mech | every chapter; Ch 12 (David carries it as it is) | |
| `vars.ch08_set` (`down`, `gone`, or nothing) | Ch 8, PUT IT BACK | Ch 10: the map | nothing counts as gone |
| `flags.ch08_kneel` | Ch 8, the bowl | every chapter after: Kurt is the vehicle | |
| `wanted_poster` | Ch 8, the tooth | every corkboard after | $1,399, a dollar under the pothole |
| `red_strat_welded` on Diego | Ch 8, the first scene | WELD, from Mark I | |
| The zine quote | Ch 8 | Ch 9 | Phoenix hid it |
| `flags.ch08_shannonGone`, `matchbook` | Ch 8, the morning after | Ch 9 to 11: she is a voice on the radio | 104.1 |
| `flags.ch09_protected` | Ch 9, the big screen | the gate to the units; the lobby | the plan is to play the lobby |
| `flags.ch09_unit3`, `flags.ch09_bolts` | Ch 9, UNIT 3; the walk back | the billboard, on the roof | nobody looks at the dog |
| `flags.ch09_house3`, `metKoolThing` (optional) | Ch 9, the third basement | the lobby's crowd | $11, on time |
| `flags.ch08_lateFee` | Ch 8, the stinger | the invoice, on the TERMS page | the amount is blank |
| `clipping`, and what Phoenix did about it | Ch 9, Dad's office | Ch 10: the toll, the fence | Lucky has not forgiven Phoenix |
| The billboard on the shoulder, and its keys | Ch 9, the stinger | Ch 11: Diego leaves in it; Ch 12: he comes back in it | WORK IS LOVE |
| The beam core | Ch 9 (Bajonka keeps it, under the billboard's deck) | Ch 11 (set by the amp), Ch 12 (the nuclear amplifier) | |
| The rider: yes or no | Ch 10 | Ch 11 (the bandanas, the salute), Ch 12 (where Bajonka sits), the summon | |
| MIC CHECK done | Ch 11 | Ch 12 MIGRAINE | Lucky sings either way |
| Jammies (`chops`) and owned nodes, per member | every chapter from Ch 2 | every chapter | see `docs/PROGRESSION.md` |
| The sticker sheet | Ch 2 on | every chapter | clipped to the Band Agreement; survives the collision |
| SCRAP, `vars.parts`, `vars.pedals`, `vars.board` | Ch 7 on | Ch 7 to 12 (WELD) | not money; never invoiced |
| `vars.terms`, `vars.clauses` | Ch 7 on | Ch 8 on; Ch 12 | the word bank; the bridges |
| `flags.ch07_cyanToggle` | Ch 7, the armory door | every chapter Phoenix is in | CYAN is a row in RIFF |
| `flags.ch07_catFine`, `flags.cop7`, `flags.ch07_birdSaid` | Ch 7, the drift, the field, the lane | their threads | optional |
| `flags.mike5` | Ch 7, the shuttle | the ninth Mike | optional |
| Lucky's GUITAR nodes | Ch 2 to 10 | Ch 12 (David's kit) | jammies refunded the morning Lucky goes clear |
| Phoenix's BASS nodes | Ch 2 on | Ch 12 (the rascal) | transposed to the synth in between |
| Postcards read | Ch 11 | Ch 12 (Diego's jammies at the airlock) | |
| `vars.bestSwing`, key item 312 (DAMAGE) | Ch 2, the Riot Solo | Ch 3 (rent), Ch 12 (fuel) | named for the player's real number |
| `vars.breakups` (game overs) | any | Lucky's first line on load; Ch 11 (Phoenix) | |
| `flags.sting138` | Ch 10, the Retention Unit | every win after | the win sting in 13/8 for good |
| The cartridge clause in the word bank | Ch 7 | Ch 12 (NOT COINCIDENTAL) | |
| `vars.stats` (game overs, missed cues, each riff's use count, dollars earned, dollars kept) | every chapter, from the backfill on | Ch 9 (Dad's balloons); the credits | a save from before the backfill starts at zero, and Dad says the records are incomplete |
| `vars.stats.brainThinks` | every chapter | the credits | counted when the line is shown, so a skipped scene does not count |
| `vars.merch` (one picked design a chapter) | every chapter | the crowds of every later chapter; Ch 12 | |
| `vars.lyrics` (one picked line a chapter) | every chapter | Ch 12, They Came from the Sky | Lucky writes the lines; a missing line is sung as a hum |
| Covers owned, the COVER slot | each chapter with an act | every fight | see `docs/PROGRESSION.md`, "Covers" |
| Zine issues held, reviews unlocked | every chapter | the ZINE page; Ch 8 (the torn page), Ch 9 (the clipping) | |
| Kurt's riff, parts switched on | Ch 7 to 12 | the Disc 2 travel music; Ch 12 | |

### Rows that wait on a sidequest

These go in the ledger above when their sidequest is taken.

| State | Written | Read | Notes |
|---|---|---|---|
| `flags.foundNo` | Ch 1, the dollar bin | Ch 5 (she knows the band, or does not) | built |
| Citations held | Ch 1 on | Ch 7 (clauses), Ch 10 (the dowry), Ch 12 (Phase 2) | PAST DUE, if taken |
| Mystery 7-inch | Ch 1 | Ch 8 (one COMMUNE line) | if taken |
| Dale Nixon credits (key items, one a chapter) | Ch 1 to 12 | Ch 12 (Greg's case) | all twelve for the reveal |

## Decisions Lucky owes, and by when

Use the bible's Default until Lucky answers. Ask again when the chapter's spec is written.

| Before | Question | Where |
|---|---|---|
| Ch 3 | Whether sidequests are flyers (which ones live is answered) | bible, sidequest open question 3 |
| Ch 10 | The second boss; Ryan's one caption; where STICKY-R happens | bible 1, 2, 5 |
| Ch 10 | Trace of Mom; backing out mid-fight; the cymbal answer; the lady in the summon | Chapter 10 brief, the rider's open questions |
| Ch 10 | A cultural read of the ceremony | Chapter 10 brief, the rider's "Before this ships" |
| Ch 11 | Diego's postcards | bible 7 |
| Any time | Whether the Zerkel Pit lot is walkable in Chapter 1 too | bible 9 |

## Cutting

Eighteen hours is the bible's number. The game does not need to hit it.

- Cut length before cutting beats. A chapter can lose a map, a hub fight or a minigame and keep its story.
- Each chapter's spec lists its cuts in order, the way `docs/DESIGN.md` does under "Risks & cuts".
- Never cut a row from the "Plants" lists above without checking what reads it.
- Never cut: a chapter's stinger, a party member joining or leaving, a boss's one rule, anything in the bible's
  mirror table.
