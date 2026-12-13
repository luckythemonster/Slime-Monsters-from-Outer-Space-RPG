# Roadmap: the whole game

The plan for building all twelve chapters. `docs/STORY_BIBLE.md` says what happens. This says in what order it
gets built, what each chapter needs from the engine, and what has to be remembered from one chapter to the next.

## Where things stand

- **Shipped:** Chapter 1, "Coagulation". Pod bay to the rubble of Palmer's, about 70 minutes. It ends on
  `flags.ch1Complete`, a save, and a return to the title screen.
- **Shipped:** Chapter 2, "Gig in the Potato Belt". The morning after to the potato in the cup holder, about 65
  minutes. It ends on `flags.ch2Complete`, a save, and a return to the title screen. The band is four.
- **In place:** Foundations (below).
- **Next:** Chapter 3, "The Merch Table Incident". Its brief is not written yet. The first step is
  `docs/chapters/CH03_BRIEF.md`, then the design spec.
- **In the shipped chapters:** two optional sidequest pieces, the tab on the hydrant flyer (Chapter 1) and VALET
  (Chapter 2). Both are built. They are described in `docs/SIDEQUESTS.md` under "In the shipped chapters".
- **Target:** two discs of six chapters, about nine hours each by the bible's own estimate. That number is a
  ceiling, not a promise. See "Cutting" at the bottom.

## The shape of the game

| Ch | Title | Source | Length | Party | Boss | Size |
|---|---|---|---|---|---|---|
| 1 | Coagulation | Episode 0 | 70 min | Lucky, Phoenix, Brian, Ryan | The Set at Palmer's | shipped |
| 2 | Gig in the Potato Belt | Issue 1 | 1.5 h | Lucky, Phoenix, Diego, Warner | Riot Drones, "The Riot Solo" | M |
| 3 | The Merch Table Incident / Eat the Rich | Issues 2 and 3 | 2 h | + Sticky, minus Warner | The Great Tuber; the Reinforced Dome | XL |
| 4 | Battle of the Bands | Issue 4 + new | 1.75 h | Lucky, Phoenix, Diego, Sticky; Bajonka playable | The poopoopeepee man; Alibi's band, then the Judges' Table | L |
| 5 | The Acoustic Embargo | Issues 5 and 6 | 1.5 h | same; Phoenix solo; Sticky solo | Kevin (The Audit); the Osmium Dozen | XL |
| 6 | Planets Collide | Planets Collide | 1 h | Lucky, Phoenix, Diego, Sticky | Kurt (unwinnable) | M |
| 7 | The Luthier of Debris | Grand Finale + new | 1.5 h | Lucky with no guitar; Shannon guest | Repo-Mech and Salvage Swarm | L |
| 8 | The Golem's Grief | new | 1.5 h | Diego leads | Sludge Duel II | M |
| 9 | Planet California | new | 2 h | Lucky, Phoenix, Diego, Sticky | Dad, "Quarterly Performance Review" | L |
| 10 | Because They Suck | new | 2 h | + Alibi guest | Brian; the Retention Unit; the rider | XL |
| 11 | The Epstein Protocol | Grand Finale | 2 h | Bajonka solo, then the band without Diego | P.E.T.E.; MIC CHECK side quest | XL |
| 12 | The Elephant in the Room | Grand Finale | 1.5 h | Lucky on voice, Phoenix, STICKY-R, Diego, David | Darnell Trunk, three phases | L |

Size is relative effort: how many new systems and bespoke scenes the chapter needs, not how long it plays.

## Foundations (in place)

What every chapter after the first stands on. Details are in `docs/ARCHITECTURE.md`, sections 6.1 and 6.2.

1. **Chapter boundaries.** `src/engine/Chapters.js` is the one table: each chapter's complete flag and entry
   script. CONTINUE on a save with `flags.ch1Complete` runs `ch02_start`, and one with `flags.ch2Complete` runs
   `ch03_start`. Until Chapter 3 is built that script shows the chapter card and TO BE CONTINUED, then returns
   to the title.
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
    load-in. Characters' lines never do. See `docs/GAGS_FOURTH_WALL.md`.

## Systems, and the chapter that first needs each

Build a system in the chapter that first needs it, and build it to be reused. Do not build ahead.

| System | First needed | Used again |
|---|---|---|
| Beat-timed input in battle (a visible beat, a timing window) | Ch 2, the crash cymbal | Ch 4, Ch 8 (slow beat), Ch 9 (count-in), Ch 10, Ch 12 |
| Bespoke minigame scenes (like `FreefallScene`) | Ch 2, zero-gravity parking | Ch 3 networking, Ch 5 paperwork, Ch 12 ROLL |
| Vehicle travel between locations | Ch 2, the space-van | Ch 8 on: Kurt is the vehicle; Ch 9: the billboard |
| Party members who start a fight unavailable and are rallied | Ch 2, HIDING and CONFUSED | Ch 6 REVERENT |
| Field statuses from the map (MELTING) | Ch 2 | Ch 5 puddle form |
| A deadline on the HUD (eviction clock) | Ch 2, shown; Ch 3, live | Ch 4, Ch 5 |
| A map-wide NOISE meter that punishes loud actions | Ch 3, the Library | Ch 5, the Panopticon; Ch 5 Osmium Dozen |
| TALK (Diego's command; a dialogue tree as an attack) | Ch 3 | Ch 4 "Which greats?"; Ch 8 COMMUNE; gone in Ch 11 |
| Enemy that grows when attacked | Ch 3, the Great Tuber | |
| The 13-step grid (Sticky's turns on an odd meter) | Ch 3 | Ch 4, Ch 10, Ch 11 (STICKY-R), Ch 12 |
| A timer bar racing a shield bar | Ch 3, the Dome | Ch 5 embargo clock |
| Solo-character chapters with their own verbs | Ch 4, Bajonka | Ch 5 Phoenix and Sticky; Ch 11 Bajonka |
| A swung timing window (the hit sits late, on the back third of the beat) | Ch 4, the poopoopeepee man | Ch 10, Alibi plays late |
| A threat bar in place of enemy HP (IMMINENT) | Ch 4, the poopoopeepee man | |
| A list the player can keep asking for or cut off | Ch 4, the poopoopeepee man | |
| A boss with no HP (a meter you fill by playing wrong) | Ch 4, THE FINGER | Ch 8 |
| Locked commands (RIFF greyed out) | Ch 4 stinger | Ch 5, Ch 7, Ch 9 beam |
| Form toggle (Cyan Phoenix) | Ch 5 | Disc 2 |
| A fight that cannot be won, with honest numbers | Ch 6 | |
| Disc flip: INTERMISSION, fake cartridge card, save relabel | Ch 6 | |
| Terms and Conditions (build attacks from a word bank) | Ch 7 | Ch 12 |
| READ on the save prompt (Bajonka's clipboard has pages) | Ch 7 | Ch 10, the rider |
| Win by matching, lose by damage | Ch 8 | |
| Balloons that cover the UI and must be slapped | Ch 9 (the pod-bay slap from Ch 1, grown up) | |
| Invoices debited on screen | Ch 9 stinger | Ch 10 MISSED CUE |
| CALL THE CHANGE (Lucky sets the meter each round) | Ch 10 | Ch 12 |
| A guest party member with a fixed kit | Ch 10, Alibi | Ch 12, David |
| A person you cannot attack | Ch 10, the rider | |
| A summon (SPOUSAL PRIVILEGE) | Ch 10, one branch | Ch 11, Ch 12 |
| Lucky "clear": no color, no crits, flat count-ins | Ch 11 | Ch 12 until Phase 3 |
| Postcards at save points | Ch 11 | |
| Optional side quest with its own hub | Ch 11, MIC CHECK | |
| A boss phase solved in the options menu or by a drag | Ch 12 | |
| The onboarding window (beige tips) | Ch 1 (built) | every chapter's tutorials; Ch 9 Dad's balloons; Ch 12 David's tips |
| Win sting variants (4/4, 13/8 once, slap to cancel, 13/8 for good, none) | Ch 2 | Ch 3, Ch 5, Ch 10, Ch 12 |
| A first line on load after a game over | Ch 2 | Ch 11 (Phoenix says it) |
| A key item named from a battle number (312 (DAMAGE)) | Ch 2 | Ch 3 rent, Ch 12 fuel |

## The chapters

Each entry: what is new to build, what it reads from earlier chapters, what it plants for later ones, and what
Lucky still has to decide. The beats themselves are in the bible and are not repeated here.

### Chapter 2: Gig in the Potato Belt

Shipped. Brief: `docs/chapters/CH02_BRIEF.md`. Spec, as built: `docs/chapters/CH02_DESIGN.md`. Fourth-wall gags
for the chapter (THE NEXT MORNING, Diego's cropped portrait, the win sting, the Toll Booth, the skip button,
nothing respawns, 312 (DAMAGE), the band broke up) are in `docs/GAGS_FOURTH_WALL.md`, and all eight are in.

- **Built here, used later:** the beat clock, the lamp and timed riffs; TIMING in Options; telegraphed locks;
  HIDING, CONFUSED and the rally; field statuses from the map; guests pinned to Lucky's level; a minigame scene
  (`ParkingScene`, with a `variant` for each vehicle); the title card and the phone insert; the deadline tag;
  PRACTICE and tier 1.
- **Optional:** VALET, the flyer on the scarecrow post. A combine, two silos, a sticker. See
  `docs/SIDEQUESTS.md`.
- **Tests:** `tests/chapter2.mjs`, `tests/chapter2_wrong.mjs`. Chapter 3 starts from
  `tests/fixtures/ch03_start.json`.

### Chapter 3: The Merch Table Incident / Eat the Rich

- **New:** NOISE meter and Shush; TALK; the Great Tuber (grows when hit, only TALK lowers Insecurity); a battle
  that is supposed to go badly (the Tantrum set, inputs degrade); the eviction clock goes live; networking
  minigame; Sticky and the 13-step grid; the Dome (SHIELD against DONENESS, Shannon heckling as a debuff).
- **Reads:** the sack of potatoes and the eviction warning from Chapter 2.
- **Plants:** Little Guy (rides to the end). THE TRUNK FUND business card. The mop-dog in a security vest. Pete
  moves in. Alibi's first contempt. Lucky signs a contract without reading it.
- **Party change:** Warner leaves at the dock. Sticky joins and stays for good.
- **Watch:** two bosses and two full locations in one chapter. Split the build at the dock.
- **Carry in:** the skill point is a jammy on screen. Chapters 1 and 2 still print CHOP and CHOPS (the PRACTICE
  page, the menu hint, the toasts in `ch02_b_road.json` and `EventRunner.js`). Rename what the player reads; the
  save field and the code stay `chops`.

### Chapter 4: Battle of the Bands

- **New:** playable Bajonka, silent, with traps (a sequence scripted to fail); the opening round against the
  poopoopeepee man (see `docs/BOSS_POOPOOPEEPEE_MAN.md`): the IMMINENT bar, scat syllables as thrown objects, a
  swung timing window, and the list under TALK with [Keep asking] / [That's enough]; dueling sets where the enemy
  is on a 4/4 grid and the party is on 13/8; THE FINGER, a meter with no enemy HP that fills on messy inputs.
- **Reads:** beat-timed input from Chapter 2; TALK and the 13-step grid from Chapter 3.
- **Plants, all required:** Greg and "I play the root notes." Greg's bass is breathing and nobody mentions it.
  Phoenix: "My brain thinks that's a nicer bass than mine." The XXX-666 under a dust cover on Alibi's riser. The
  bracket board: KURT BREEZESTEIN, DISQUALIFIED (EXCESSIVE TONNAGE), then THE POOPOOPEEPEE MAN, DISQUALIFIED
  (SANITATION). Bajonka's claymore fails here so it can work in Chapter 11. Earl Man on bass and the two session
  players in clean shirts who walk off: Chapter 10 needs all three sprites.
- **Rule:** the bar is the only filthy thing in the fight. Nothing gross is ever shown.
- **Watch:** the opening round adds about fifteen minutes and a third fight. It is a mid-boss, so it is cut
  before any plant is.
- **Ends:** RIFF greys out. DAY 1 / 30.

### Chapter 5: The Acoustic Embargo

- **New:** a chapter with no music. Every action has a decibel cost against the PANOPTICON meter. Lucky as a
  puddle (moves through gaps, cannot fight). Cyan Phoenix. A jargon duel (buzzwords as cards). The paperwork
  minigame, with a stamp hidden in another menu. Sticky's silent solo fight where NOISE replaces HP.
- **Plants:** the packing slip, QTY 13, SHIPPED 12. Pete's reveal.
- **Watch:** the largest count of one-off systems in Disc 1. Spec the cuts before building.

### Chapter 6: Planets Collide

- **New:** the unwinnable Sludge Duel. Standard boss UI, honest damage numbers, a bar labeled GRAVITY that
  climbs regardless. ONE MORE CHORD. INTERMISSION for ten unskippable seconds. The fake PLEASE TURN THE
  CARTRIDGE OVER card. The save slot relabels itself DISC 2.
- **Loses:** the apartment, the van, Planet Minnesota (Kurt puts it back in Chapter 8), the laser guitar. Lucky's instrument slot reads a blank dash.
  Phoenix's reads SYNTH.
- **Plants:** Bajonka saved the Tinny Ride Cymbal and not the guitar case.
- **Rule:** the HUD never fakes a number in this fight. The only lies are the label and the cartridge card.

### Chapter 7: The Luthier of Debris

- **New:** Lucky with no RIFF. Terms and Conditions: shouted clauses become physical blocks, longer clauses hit
  harder and cost Breath, and the swarm "accepts" any clause used twice. The hubcap guitar is forged mid-fight.
  The save prompt gains READ.
- **Plants:** Phoenix's four synth notes, which finish as a bassline in Chapter 12. The voice is already the
  weapon here. Chapter 12 pays that off.

### Chapter 8: The Golem's Grief

- **New:** Sludge Duel II. Winning by damage is a game over with its own card. The real win is matching Kurt:
  slow-beat input, Phoenix's drone, Diego's COMMUNE, and Sticky's job is to not play. Kurt becomes the vehicle.
- **Plants:** the zine pull-quote on the bulletin feed. Lucky does not see it. Phoenix closes the feed.
- **Optional:** THE VFW, the first landing once Kurt is the vehicle. David is at the board. It writes
  `flags.metDavid`. It needs a strip below the battle frame, which Chapter 12 needs anyway. See
  `docs/SIDEQUESTS.md`.
- **In hand:** `kurt_map`, Kurt as the vehicle (`tools/sprites/kurt_map.txt`, 32x48, the same anims as
  `van_map`). Nothing uses it yet.

### Chapter 9: Planet California

- **New:** Dad's fight. Intercom balloons grow while he talks, cover the battle UI, and must be slapped
  mid-sentence. Rebuttals heal him. The roof: commands grey out one by one, then come back, and the count-in is
  the timing window. Bajonka's first invoice is debited on screen.
- **Reads:** the pod-bay slap from Chapter 1. `vars.billboardsTagged` from the freefall, if it is cheap to honor.
  The tab from the hydrant flyer: with it, the line under LUCKY: COME HOME (bible, "Under the billboard").
- **Never cut:** UNIT 3. NOW LEASING. The missing billboard and the four bolts. The clipping left on the carpet.
- **Lucky decides:** whether invoices take real money (bible open question 4).

### Chapter 10: Because They Suck

- **New:** Brian's fight, won by never speaking. The Retention Unit, with CALL THE CHANGE. Alibi as a guest.
  The fence. Then the rider: see `docs/SUBPLOT_BAJONKA_RIDER.md` for both branches, the ceremony, the fight
  Lucky cannot win, and the summon.
- **Reads:** the Tinny Ride Cymbal (it leaves the inventory here). The denim heckle and Zerkel Pit from Chapter
  1: "because they suck" is on the gift-shop mug. The poopoopeepee man from Chapter 4: he is the house act at
  Palmer's II with Earl and two new players, the old session players work the gift shop, and on the way back
  from the woods the new players are gone too. No fight; two NPC states of one room and a flyer.
- **Never cut:** the second lineup and the HELP WANTED flyer. The gag is the reason he comes back.
- **Lucky decides:** bible open questions 1, 2 and 5, and the four open questions in the rider doc.
- **Gate:** the ceremony needs a read from someone who grew up with Thai weddings before it is built.

### Chapter 11: The Epstein Protocol

- **New:** Lucky clear. Bajonka's stealth infiltration and her duel with Pete (no HP numbers, no music). The
  Soy Boys. STICKY-R. Postcards from Diego at each save point. The optional MIC CHECK side quest: see
  `docs/SIDEQUEST_MIC_CHECK.md`.
- **Absent:** Diego, so no TALK.
- **Lucky decides:** bible open question 7.

### Chapter 12: The Elephant in the Room

- **New:** five people on stage. David is a guest and plays from the sound booth, which is where the camera is:
  his row sits below the battle frame, on the player's side (see `docs/GAGS_FOURTH_WALL.md`). The Paywall.
  The Golden Throne. The fourth-wall break. The ending is V1, "Roll Him Up", with V3's banked crowd underneath:
  `vars.crowdBank` is the Phase 3 damage. The collage behind the elephant deliberately breaks the palette rule.
- **Reads:** everything. MIGRAINE if MIC CHECK was done. Where Bajonka sits depends on the rider.
- **Art rule:** the photo collage is implied, never named, and uses no real person's likeness.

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
| `vars.crowdBank` | every gig: Ch 1 banks 80 (Zerkel Pit 40, Palmer's 40); Ch 2 banks 40 to 60 (the set, by how much of it was on the crash) | Ch 12 Phase 3 | |
| Raw Cosmic Potatoes (key item) | Ch 2, the dock | Ch 3 (the merch) | VANGUARD PROPERTY; the door money |
| Eviction Warning (key item), `flags.evictionWarned`, `vars.deadlineLabel` / `deadlineValue` | Ch 2, orbit | Ch 3 (the clock goes live) | the tag reads EVICTION: PENDING until then |
| Warner in the party (pinned to Lucky's level, no jammies) | Ch 2, the door | Ch 3 (he leaves at the dock) | |
| `flags.bajonkaSummon` | Ch 2, the dock | Ch 3 (the BAJONKA command) | planted, not built |
| `flags.clipboardSlapped` | Ch 2, the dock | Ch 3 (signed blind), Ch 7 (read) | [Read it] is on the prompt, gray |
| The word SQUELCH (`state.words`) | Ch 2, the descent | every chapter | |
| GUITAR SWING (`flags.guitarSwing`) | Ch 2, the Riot Solo | every chapter with a drummer on stage | |
| The POTATO BELT sticker, The Mohawk | Ch 2, the barn and the door | every chapter until the collision takes what is not worn | |
| `flags.tollClipped`, `flags.bajonkaParked`, `vars.parkTries` | Ch 2, the road | optional lines later | |
| Tab (NO) (key item `no_tab`, `flags.noTabTaken`; optional) | Ch 1, the hydrant; or Ch 5, the stairwell | Ch 5, Ch 9 (the line under the billboard), Ch 10 (the hydrant) | never leaves; see `docs/SIDEQUESTS.md` |
| `flags.ch02_valetDone`, `flags.bajonkaValet`, `vars.valetTries`, the MY OTHER VAN IS A COMBINE sticker | Ch 2, the trench (VALET) | Ch 2 (the belt) | VALIDATION is cut |
| `flags.parkSkipSeen` | the first parking Bajonka is offered | Ch 2 (VALET: the skip line is not said again) | there is no third parking |
| `flags.metDavid` | Ch 8, the VFW (optional) | Ch 11 (the last postcard), Ch 12 (the airlock) | default: not met |
| `smfos.settings` (TIMING, volumes, text speed) and `smfos.meta` | Ch 2, Options | every later rhythm system | kept on the machine, outside the save |
| Little Guy | Ch 3 | cup holder to the end; Ch 11 goes with Diego | |
| Contract signed unread | Ch 3 | Ch 7 (Lucky reads every page) | |
| The XXX-666 | Ch 4 seen, Ch 5 slip, Ch 10 burnt out | Ch 11 STICKY-R | thirteenth of a baker's dozen |
| Greg's bass | Ch 4 | Ch 12 | it is a rascal |
| How far down the list the player got (0 to 7) | Ch 4, the opening round | Ch 10 ("You asked." / "All seven.") | all seven also awards the ONE OF THE GREATS sticker |
| The poopoopeepee man's first band (two session players) | Ch 4 | Ch 10 (the gift-shop register) | same Earl, new band |
| PONCHO (WEAR) | Ch 4 | any | never needed |
| Phoenix's four notes | Ch 7 | Ch 12 | |
| The zine quote | Ch 8 | Ch 9 | Phoenix hid it |
| The beam core | Ch 9 (Bajonka keeps it) | Ch 11 (set by the amp), Ch 12 (the nuclear amplifier) | |
| The rider: yes or no | Ch 10 | Ch 11 (the ring, the salute), Ch 12 (where Bajonka sits), the summon | |
| MIC CHECK done | Ch 11 | Ch 12 MIGRAINE | Lucky sings either way |
| Jammies (`chops`) and owned nodes, per member | every chapter from Ch 2 | every chapter | see `docs/PROGRESSION.md` |
| The sticker sheet | Ch 2 on | every chapter | clipped to the Band Agreement; survives the collision |
| SCRAP | Ch 7 on | Ch 7 to 12 (WELD) | not money; never invoiced |
| Lucky's GUITAR nodes | Ch 2 to 10 | Ch 12 (David's kit) | jammies refunded the morning Lucky goes clear |
| Phoenix's BASS nodes | Ch 2 on | Ch 12 (the rascal) | transposed to the synth in between |
| Postcards read | Ch 11 | Ch 12 (Diego's jammies at the airlock) | |
| `vars.bestSwing`, key item 312 (DAMAGE) | Ch 2, the Riot Solo | Ch 3 (rent), Ch 12 (fuel) | named for the player's real number |
| `vars.breakups` (game overs) | any | Lucky's first line on load; Ch 11 (Phoenix) | |
| `flags.sting138` | Ch 10, the Retention Unit | every win after | the win sting in 13/8 for good |
| The cartridge clause in the word bank | Ch 7 | Ch 12 (NOT COINCIDENTAL) | |

## Decisions Lucky owes, and by when

Use the bible's Default until Lucky answers. Ask again when the chapter's spec is written.

| Before | Question | Where |
|---|---|---|
| Ch 3 | Whether sidequests are flyers (which ones live is answered) | `docs/SIDEQUESTS.md` |
| Ch 8 | Whether the VFW is ever required | `docs/SIDEQUESTS.md` |
| Ch 9 | Do invoices take real money | bible 4 |
| Ch 10 | The second boss; Ryan's one caption; where STICKY-R happens | bible 1, 2, 5 |
| Ch 10 | Trace of Mom; backing out mid-fight; the cymbal answer; the lady in the summon | rider doc |
| Ch 10 | A cultural read of the ceremony | rider doc, "Before this ships" |
| Ch 11 | Diego's postcards | bible 7 |
| Ch 3 | The BAJONKA summon: built or not | bible 11 |
| Any time | Whether the Zerkel Pit lot becomes walkable | bible 9 |


## Cutting

Eighteen hours is the bible's number. The game does not need to hit it.

- Cut length before cutting beats. A chapter can lose a map, a hub fight or a minigame and keep its story.
- Each chapter's spec lists its cuts in order, the way `docs/DESIGN.md` does under "Risks & cuts".
- Never cut a row from the "Plants" lists above without checking what reads it.
- Never cut: a chapter's stinger, a party member joining or leaving, a boss's one rule, anything in the bible's
  mirror table.
