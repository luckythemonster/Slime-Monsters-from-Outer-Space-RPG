# Chapter 9 brief: Planet California

Everything story for Chapter 9 lives here: the beats, the build plan, the sidequests, the fourth-wall gags and any set piece that happens in this chapter. Characters, voice rules, the mirror table, running gags and Lucky's numbered decisions are in `docs/STORY_BIBLE.md`. Levels and gear are in `docs/PROGRESSION.md`.

## Story

**Locations:** Planet California · the basement circuit and the storage unit where Lucky's old band played · the Vanguard Lifestyle Tower (lobby, Dad's office, the roof). ~2 h. *(canon, Lucky)*
**Party:** Lucky, Phoenix, Diego, Sticky. Bajonka slips off during the lobby gig (field).

**Beats**

1. One billboard reads LUCKY: COME HOME. "My brain thinks this planet is a mall that ate a mall." / "The vibes here are laminated." *(new)*
2. Laserstein is here, buying protection from Dad.
3. The basements: nobody remembers the band. The old storage unit has a new padlock and a laminated sign: UNIT 3. NOW LEASING. Through the gap under the door, somebody else's boxes. Chapter 1's "Or they're not. I didn't check." gets its answer: they're not. Lucky stands there a beat too long. Bajonka sits down next to them. *(new; canon, Lucky)*
4. On the walk back, one WORK IS LOVE billboard is missing from its frame. Four bolts on the pavement. Phoenix: "My brain thinks somebody stole a billboard." Nobody looks at the dog. *(new)*
5. The band crashes the lobby gig; the deal collapses; Dad has Laserstein arrested to save face and shipped to maximum security.
6. Dad's office: beige, in the flesh. Phoenix, still gray, sits up straight: "My brain thinks you're a coward, sir." *(new)* — the tic, aimed outward for the first time.
7. *Boss.*
8. *The lie lands.* The clipping is still on the carpet where it fell — *"I quit because they suck." — R., former drummer.* Lucky, magenta, to Phoenix: "You knew." / "My brain thinks I was protecting the set." *(new)* Nobody says his name. Lucky does not forgive Phoenix here; they put the clipping in their pocket. *(canon, Lucky: Chapter 2's beat, landed here)*
9. "I'm proud of you, in a demographic sense." Dad slides a badge across the desk: "Expense it." *(new)* His assistant stamps Diego's visa.
10. The roof. The star-cruiser from screen one descends; a tractor beam locks on Lucky; the commands grey out one by one. Dad, on the intercom: "Yes. They're on the roof. Bill it to retention." / "My brain thinks this is the part where we get re-podded." *(new)*
11. **THE HAN SOLO MOMENT (Tweak 5).** Every command is grey. Then every billboard on the planet cuts to one image, a crumpled flyer: GIG TONIGHT: THE ROOF. NO GUITAR SOLO NECESSARY. A stolen billboard with an engine bolted to it rises past the roofline. Nobody is visibly driving it. Cut to the cruiser's beam console. The operator looks down. A Shiba-mix is sitting politely on his keyboard. "Hey... is that a dog?" Cut to the hull. THUD. The beam stutters; the commands light back up. Lucky counts themself in, "One, two, three, four!", and the count-in is the timing window: the player takes the shot. Lucky's first full chord on the hubcap guitar blows the beam. The billboard pulls alongside with Bajonka in the driver's seat, keys in her mouth. Sneeze. *(new; canon, Lucky: the rescue is Bajonka's)*

**Boss — DAD, "Quarterly Performance Review" (Toon 1).** His attacks are intercom balloons that grow while he talks and physically cover the battle UI — Lucky's HP is under WORK IS LOVE. Each must be slapped mid-sentence with the Chapter 1 timing or lands as full damage and pushes Lucky's color toward beige. Rebuttals *heal* him; party support pushes the beige back. His worst balloon isn't his: a clipping, *"I quit because they suck." — R., former drummer*, "Retention pulled it from a zine in Duluth. Even your drummer agrees with me." It grows faster than the others and covers Phoenix's row first; slapped or not, it falls to the carpet and stays there for beat 8. *(canon, Lucky)* You win by refusing to argue and playing; the finisher is "I want to make the loudest, most obnoxious noise possible until this whole empire gets a migraine."

**Under the billboard (optional).** *(canon, Lucky; wording is proposal)* LUCKY: COME HOME is a lost-pet flyer with a budget, and the game has one of those already: LOST: CAT. ANSWERS TO 'NO.', on a hydrant on Cedar, with SHE'S AT EXTREME NOISE. SHE'S FINE. written underneath in somebody else's hand. If the band is carrying the tab from that flyer, then on the walk from the roof to Kurt the billboard has a line under it in Sharpie: THEY'RE AT THE GIG. THEY'RE FINE. Phoenix is capping a Sharpie. Nobody says anything. It is the first thing Phoenix does after "You knew." No dialogue, no choice. See "Sidequests" below.

**Stinger:** The billboard docks against Kurt's shoulder. Bajonka drops an invoice on Lucky's amp: BEAM EXTRACTION, 1 @ $5. The money counter drops to $0. Phoenix: "My brain thinks that's a fair rate." *(new; canon, Lucky)*

## The rescue (Bajonka)

**What happens.** The literal Death Star: the ship Lucky escaped from, come back for them. Tractor beam, power cut, commands greying out, the BAJONKA summon included if it ships (see the rider, `docs/chapters/CH10_BRIEF.md`). She comes anyway. A stolen billboard, a flyer on every screen on the planet, a beam operator, "is that a dog?", THUD. The beam stutters and the player takes the shot on Lucky's own count-in. *(canon, Lucky)*

**Why her.** (1) Chapter 9 asks whether Lucky's old life was real, and the answer is a padlock: UNIT 3. NOW LEASING. Nobody from that life is coming. (2) The one who does come has been there since before the alley, since Lucky took her off Fuck It Island *(canon, Lucky)*, and Lucky has never asked her a single question. That is the debt the rider collects in Chapter 10. (3) She clears the shot; she does not take it. The rescue rewards growth instead of replacing it. (4) At the final boss the arrival would compete with the fourth-wall break; here it is the climax of its own chapter. (5) The drummer problem never needed a rescuer. It needed Lucky to count the band in, and on this roof they do it for the first time as a choice.

**What the cut character carried, and where it went.** *(canon, Lucky)* Count-ins and CALL THE CHANGE: Lucky, which is where the comics had them ("One, two, three, four!"; Planets Collide, "The New Leader"). Fines: Bajonka's clipboard. NO GUITAR SOLO NECESSARY: Bajonka's flyer again, as in Episode 0. The sustain that holds the finale open: Kurt's chord. Bass in Disc 2: nobody, until Greg's.

## Build plan

- **New:** Dad's fight. Intercom balloons grow while he talks, cover the battle UI, and must be slapped
  mid-sentence. Rebuttals heal him. The roof: commands grey out one by one, then come back, and the count-in is
  the timing window. Bajonka's first invoice is debited on screen.
- **Reads:** the pod-bay slap from Chapter 1. `vars.billboardsTagged` from the freefall, if it is cheap to honor.
  The tab from the hydrant flyer: with it, the line under LUCKY: COME HOME ("Under the billboard", in Story and in Sidequests).
- **Never cut:** UNIT 3. NOW LEASING. The missing billboard and the four bolts. The clipping left on the carpet.
- **Lucky decides:** whether invoices take real money (bible open question 4).

## Sidequests

| Ch | Sidequest | What you do | Pays |
|---|---|---|---|
| 9 | THE BASEMENT CIRCUIT | Three house shows, each with a house rule: shoes off, done by ten, the landlord is upstairs. Nobody remembers the old band. By the third basement somebody remembers this one. It sits before UNIT 3 and does not soften it. | the chop fight; crowd |

**ANSWERS TO 'NO.'** The cat's stop in this chapter. The thread is in the bible, "Sidequests".

| Ch | Where | What happens |
|---|---|---|
| 9 | under LUCKY: COME HOME | See below. |

**LINER NOTES.** This chapter's BASS: DALE NIXON credit, proposed: a basement's handwritten flyer. The thread is in the bible, "Sidequests".

### Under the billboard

**Chapter 9: the echo.** *(canon, Lucky)* LUCKY: COME HOME is the same flyer with a budget. Dad's billboard and the
hydrant say the same thing, and both get the same answer. If the band holds the tab, then on the walk from the roof
to Kurt the billboard has a line under it in Sharpie:

> LUCKY: COME HOME.
> (Underneath: THEY'RE AT THE GIG. THEY'RE FINE.)

Phoenix is capping a Sharpie. Nobody says anything. Lucky has not forgiven Phoenix for the clipping, and this is
the first thing Phoenix does afterward. It is a look, not a scene: no dialogue, no choice, no fourth wall. Without
the tab the billboard reads as it did in beat 1.

## Fourth wall

- **Onboarding, paid.** Dad's balloons are the beige tutorial boxes: same frame, same font. Lucky: "You wrote the tutorials." Dad: "Somebody had to onboard you." The first tutorial in the game taught Lucky to slap the tutorial.
- **Open enrollment.** When a balloon covers Lucky's HP: Lucky: "I can't see my health." Dad: "Your health is a benefit, Lucky. You can see it at open enrollment."
- **The roof.** As the tractor beam greys the commands one by one, Lucky reads them out like a roll call. "RIFF. STRUM. ITEM." Then RUN greys out. Lucky: "They took RUN." Phoenix: "My brain thinks we've never had RUN." (No scripted fight has ever let them flee.) Then the flyer, the billboard, the dog.
