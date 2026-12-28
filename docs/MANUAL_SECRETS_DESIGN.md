# The manual's secrets: design

The game ships with a printed booklet. In the fiction it is a Vanguard onboarding handbook, FORM 13-B, that the
band stole and wrote on. This spec covers what the game itself does about the booklet: one door that asks for it,
and six secrets that the booklet hints at and never explains.

Every line of text in this spec is new and is a proposal. Nothing here comes from the comics.

## Pillars

1. **The game never says there is a manual.** No character mentions the booklet. The door asks for a form number,
   and that is all it asks.
2. **The booklet never says there is a secret.** Its print forbids things. Its handwriting leans on them. Nobody
   writes down an answer.
3. **Nothing here is on the critical path.** A player who never sees the booklet finishes the game and misses
   nothing that the story needs.
4. **Each secret pays small.** A sticker, a slip of paper, a page, a song. Every chapter still ends broke.
5. **Six depths.** One is found the first week. One cannot be finished until Disc 2. One pays off in Chapter 12.

## The seven things

| # | Name | Where | The booklet's hint | It pays | Built with |
|---|---|---|---|---|---|
| 0 | The form number | Blue Line, operator door, Chapter 1 | KNOCK down the side of page 2. FORM 13-B in every footer. | The cab opens. A sticker. | Disc 1 |
| 1 | The price gun | The title screen | The barcode on the back. "It's a number." | JUKEBOX on the title menu | Disc 1 |
| 2 | Knock in thirteen | The same door | The dark squares on page 13 | A transfer | Disc 1 |
| 3 | Section 13 | Any save point | The dog in the footers. THUD on page 13. | The missing section, on the clipboard | Disc 1 |
| 4 | 8:51 | The blank row in Options | "It has been 8:51 for some time." | A song | Disc 1 |
| 5 | The special order | Extreme Noise, the counter | The pink letters | A receipt now. The rest in Chapter 12. | Disc 1, then Chapter 12 |
| 6 | The claim | A claims window, Disc 2 | Every 13th word of the warranty. Section 13. | The ninth Mike | Disc 2 |

Secrets 3 and 6 are a chain. Section 13 is the only place that says where a claim is filed.

## Scene by scene

### 0. The form number (`npc_rail_operator`, `rail_car`)

The door already reads OPERATOR ONLY, Phoenix already thinks nobody is driving, and a knock is already answered in
7/8. All of that stays. After the first knock the door has two more things on it.

Once `flags.knockedOperator` is set, the choice is: **Knock**, **Turn the wheels**, **Don't**.

**Turn the wheels:**

1. narrator: "A brass plate under the handle. FORM NUMBER. Four wheels."
2. `dial`, four wheels.
3. Wrong answer. narrator: "The plate does not care." Lucky, to the door: "You're a door. Who gives a door a form."
   The door can be tried again.
4. Right answer, `13-B`. sfx `latch`. narrator: "The latch gives."
5. narrator: "The cab. One seat. Nobody in it."
6. narrator: "The throttle is taped forward."
7. Phoenix: "My brain thinks I was right. My brain thinks I do not feel better."
8. narrator: "There is a sticker on the dash."
9. Give `sticker_nobody_driving`. Toast: "Got NOBODY IS DRIVING."
10. narrator: "Something knocks. Under the floor. In 7/8."
11. Set `flags.cabOpen`. From then on the door reads: "OPERATOR ONLY. It is open. Nobody minds."

The cab is not a map. It is six lines and a sticker. Nobody is ever seen in it, and who knocks is never explained.

### 2. Knock in thirteen (the same door)

Once `flags.knockedOperator` is set, **Knock** opens the `knock` window in place of the old line: a bar of thirteen
steps, slow, with no marks on it. The player knocks with confirm.

- Knocks on steps 1, 4, 7, 10 and 12 and on no others, in one bar:
  1. The five knocks come back through the door, at twice the pace. narrator: "Someone knocks back. In thirteen."
  2. Phoenix: "My brain thinks that was not 7/8."
  3. If Ryan is in the party, `ryan_caption`: "[I can't count that.]"
  4. `insert`, a paper slip: "TRANSFER. GOOD FOR ONE RIDE. NOT VALID IN 4/4."
  5. Give `transfer`. Set `flags.knockedThirteen`. The slip comes once. A second thirteen gets the knock and no slip.
- Anything else: the old answer. "Someone knocks back. In 7/8."
- A bar with no knock in it is not an answer. The window waits.

Once the cab is open the door offers **Knock** and **Don't**, and the knock still works.

The grid in the booklet shows which squares are dark. The window in the game shows thirteen plain squares. The
player brings the pattern.

### 3. Section 13 (any save point)

The rule: **thirteen saves in a row, on the same page, at the same save point, without taking a step.** A step, a
different page or a different save point starts the count again. A save that is declined does not count and does
not start it again. Nobody does this by accident.

On the thirteenth:

1. The save completes as usual.
2. `blackout`. The word THUD lands in the dark.
3. Lights. A sheet of paper is on the floor beside Bajonka. She is looking the other way.
4. narrator: "A page. It is warm."
5. Give `section_13`. Toast: "Got Section 13."
6. Set `flags.section13`. It happens once per save file. A save that reaches thirteen and is closed before the
   page lands gets it on the next save of the run.

She is never seen moving and nobody asks her anything. The page becomes a sheet on the clipboard, after LEDGER.
It is the handbook's own print, with no handwriting on it:

```
SECTION 13
RETURNS

Personnel are not returnable.
Personnel may return.

A claim is filed in person, at a
claims window. The window is not lit.

Bring all eight mikes. A claim
without all eight is not heard.

Do not sign for anyone else.
```

The N in RETURNS is pink. It is the thirteenth letter.

### 4. 8:51 (the blank row in Options)

Options has one blank row at the bottom. It does nothing. That stays true for 1,439 minutes a day.

When the player's own clock reads 8:51 PM, the row reads `IT IS 8:51.` and its hint reads "Again." Confirm on it:

1. The page's music stops and the song `eight_fifty_one` plays for as long as Options is open. Leaving Options
   brings back the song that was under it.
2. The song joins the list of songs this machine has heard.
3. At 8:52 the row is blank again. The song finishes.

The game's own clocks have always said 8:51. This is the one time they are right.

### 1. The price gun (the title screen)

On the title menu cancel does nothing. Held for three seconds it opens the `dial` with thirteen number wheels
under the label `ITEM NO.`

- Wrong number: "NO SALE." The dial closes.
- `0312882112138`, the booklet's barcode: sfx `register`. The title menu gains a fourth row, **JUKEBOX**, and
  keeps it on this machine.

JUKEBOX is a sound test. It lists the songs this machine has heard, by title, in the order they were first heard.
Confirm plays one. Cancel goes back. Under each title is one credit line. For the band's own songs it reads
`BASS: PHOENIX`. For every other song it reads `BASS: DALE NIXON`. An arrangement with a title of its own, such as
the thirteen of a song, is a row of its own.

A song that has not been heard is not listed, so the list spoils nothing.

### 5. The special order (`npc_en_volunteer`, `extreme_noise`)

The volunteer at the counter gets one more line of choice: **Special order**. It is there from the second visit,
with or without the weed to sell. The first visit is still the binder and the shop.

1. narrator: "A pad of slips. SPECIAL ORDERS. PRINT CLEARLY."
2. `dial`, ten letter wheels, under the label `ARTIST`.
3. `DALE NIXON`:
   1. volunteer: "Everything he's on? That's the store."
   2. `insert`, a slip: "SPECIAL ORDER. ARTIST: DALE NIXON. TITLE: ALL. DEPOSIT: $0. READY: WHEN HE IS."
   3. Give `special_order_slip`. Set `flags.specialOrderNixon`. The slip comes once. Asked again, the volunteer
      says the line and writes nothing.
4. `NO`: narrator: "Somewhere in the store, a cat looks up."
5. `MIKE`: volunteer: "Which one."
6. Anything else: volunteer: "We can't get that."

The slip is a key item and does nothing in Disc 1. Chapter 12 answers it at Greg's case. The rule is in
`docs/chapters/CH12_BRIEF.md` under "LINER NOTES: the reveal", and its lines are written with that chapter.

### 6. The claim (Disc 2)

The rule, for the chapter that places it:

- There is one claims window in Disc 2. It is a dark opening with nothing drawn in it.
- With fewer than eight Mikes: narrator: "A claims window. It is not lit. Nobody is heard."
- With all eight: `blackout`, and the scene stays dark. narrator: "A voice in the dark says a name." The speaker
  plate reads MIKE IX. He has no sprite and no portrait, and he has no lines in this spec. Toast: "Mike IX. That
  is 9 of 8." Give `sticker_ix`. Lights.

Which room holds the window is decided in the spec of the chapter that places Mike VIII.

## Items

| id | Name | Kind | Text | Effect |
|---|---|---|---|---|
| `sticker_nobody_driving` | NOBODY IS DRIVING | sticker | "Off a dashboard. It goes where it is going. SPD +2." | `bonus.spd: 2` |
| `transfer` | Transfer | consumable, battle only | "Good for one ride. Not valid in 4/4." | Shown to Fare Compliance (`fare`, `fare_senior`), that enemy reads it twice and leaves, and a trainee with them follows. Full XP, no money. With nobody to show it to, it is gray. |
| `section_13` | Section 13 | key | "It is warm." | Holds the SECTION 13 sheet on the clipboard |
| `special_order_slip` | Special Order Slip | key | "READY: WHEN HE IS." | None in Disc 1 |
| `sticker_ix` | IX | sticker | Written with Disc 2. | Written with Disc 2. |

## Assets

- `obj_page`, 16x16: a sheet of paper on the floor.
- The transfer and the order slip are the stamped paper slip the game already has (`insert` with `slip`).
- The dial, the knock window and the JUKEBOX page are drawn from the existing window frame and font. No new sheet.
- Song `eight_fifty_one`: 51 seconds, 85 BPM, no loop. One guitar and the room. It is an instrumental.
- Sound `register`. The latch is the case latch the game already has.

No gear layer is needed. Stickers are too small to draw, and each new one gets its line in `tests/data.test.mjs`.

## Engine extensions

- **E-1 `dial`.** `{"dial": {"label": "FORM NUMBER", "wheels": 4, "set": "alnum", "to": "vars.dial"}}`. A window
  of wheels. Left and right pick a wheel, up and down turn it, confirm enters, cancel leaves and writes `null`.
  `set` is `digits`, `letters` (a space, then A to Z) or `alnum` (letters, digits and a dash). Window type `dial`.
- **E-2 `knock`.** `{"knock": {"steps": 13, "want": [1, 4, 7, 10, 12], "to": "vars.knock"}}`. A bar of plain pips
  (`src/ui/KnockWindow.js`) and a score: `true` when one full bar's presses match `want` and nothing else. It runs
  on the frame clock in thirteen. TIMING WIDE widens the window. TIMING AUTO is as wide and does not knock for the
  player. With `"play"` in place of `want` nobody is asked, and those steps are knocked back. Window type `knock`.
- **E-3 The save run.** `cmd_save` keeps `vars.saveRun = {slot, map, at, n}`. A step taken by the player clears
  it. At thirteen or more, with `flags.section13` unset, it runs `secret_section13`.
- **E-4 The clock.** `machineClock()` in `src/engine/Settings.js` returns the machine's local hour and minute.
  `?clock=20:51` pins it. A driven browser reads noon, so no suite changes at 8:51 PM.
- **E-5 Heard songs.** `Settings` keeps `heard`, a list of song ids, outside the save.
- **E-6 The title.** A held cancel on the title menu, the `jukebox` setting, the JUKEBOX row and the JUKEBOX page
  (window type `jukebox`).
- **E-7 The clipboard.** `TabsPage` takes a fourth sheet, `section13`, when the item is held.
- **E-8 The item effect `dismiss`.** An item can send one named kind of enemy away, and `follow` names who goes
  with them.
- **E-9 `$self` and `beside`.** `face` takes `"who": "$self"`, the entity whose script is running, and `spawn`
  takes `"beside"` in place of a tile. Section 13 puts the page beside whichever save point the player is at.

Three new window types means three new cases in the test drivers: `tests/lib/harness.mjs` and the two private
loops in `tests/chapter1.mjs` and `tests/chapter1_wrong.mjs`. They cancel each one.

## Tests

- `tests/secrets.mjs`, the honest path. The form number opens the cab. The thirteen knock gives the transfer, and
  the transfer sends Fare Compliance away. Thirteen saves give the page, and the sheet is on the clipboard. The
  pinned clock at 20:51 changes the row and plays the song. The barcode adds JUKEBOX, and the list holds only
  heard songs. DALE NIXON gives the slip.
- `tests/secrets_wrong.mjs`, the twin. A wrong form number leaves the door shut. A knock in four gets 7/8 back.
  Twelve saves, one step and one more save give nothing. 20:50 and 20:52 leave the row blank. A wrong barcode
  says NO SALE and adds no row. A wrong artist gets "We can't get that." TIMING AUTO does not solve the knock.
- `tests/data.test.mjs`: the new items, scripts and the song resolve.
- Every earlier suite stays green. The title menu has three rows until the barcode is entered, and Options keeps
  its row count, so no existing expectation changes.

## What the booklet carries

The booklet is not in this repository. Each secret is findable from it. Each hint is a rule the handbook gives or
a note somebody wrote:

- Page 2: the first letters of the safety notices spell KNOCK. Every footer reads FORM 13-B.
- Page 5, in print: on the title page, cancel does nothing, and it must not be held.
- Page 8, in print: a page is initialed once. Thirteen times is excessive.
- Page 13: the dark squares. THUD in the footer, where the dog was.
- Page 16, in print, under Extreme Noise: it has been 8:51 for some time. Special orders are discouraged.
- Page 19, in print: one row in Options has nothing on it. It is not broken. It is not time. The warranty.
- Page 20: the barcode. ITEM NO. Thirteen digits. A space is not a digit.
- One pink letter in each section title.

## Build order

1. Engine: `dial`, `knock`, the save run, the clock, heard songs, `dismiss`. Fast tests green.
2. The door: the form number, the cab, the thirteen knock, the transfer, the sticker.
3. Section 13: the script, the page on the floor, the clipboard sheet.
4. The title: the price gun, JUKEBOX, 8:51 and its song.
5. The special order.
6. `tests/secrets.mjs` and its twin. The bible, the roadmap and the Chapter 12 brief in the same pull request.
   The booklet's second printing.

The claim is built with Disc 2.

## Risks and cuts

- **Chapter 7 part two is in the same engine files** (`EventRunner.js`, `UIScene.js`, the test drivers).
  Whichever of the two merges second takes the other in.
- **The door is missable.** The Blue Line is only ridden in Chapter 1. A save that is past it cannot go back.
- **The clock is the player's.** Anyone can set a clock to 8:51. That is fine. It is a secret, not a lock.
- **The knock is a timing test.** If it proves too strict on a slow machine, widen the window before cutting it.
- **Cuts, in order:** the JUKEBOX credit line; the song for 8:51 (the row can play `snow`); the `dismiss` effect
  (the transfer becomes a keepsake); the special order's two joke answers.

## Open questions

Each has a Default. The build uses the Default unless Lucky answers.

1. **What Section 13 says.** *Default:* the eleven lines above.
2. **Does Mike IX speak?** He is a real musician, so this spec gives him no lines. *Default:* the narrator says a
   voice says a name, and that is all. *Alternative:* Lucky writes his line.
3. **What the claim pays.** *Default:* a sticker, IX.
4. **Is the door only in Chapter 1?** *Default:* yes. *Alternative:* the Blue Line comes back once in Disc 2.
5. **The JUKEBOX credit line.** *Default:* BASS: DALE NIXON on every song that is not the band's.
6. **Secret 5 was pitched as naming a save.** Save pages have no names. *Default:* the special order at Extreme
   Noise, paid off in Chapter 12.
7. **Does the booklet live in this repository?** Its handwriting fonts are third-party. *Default:* no. It stays
   in the project's files.
