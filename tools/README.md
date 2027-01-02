# tools/ — art pipeline

All art is ASCII pixel maps turned into PNGs by `python3 tools/gen_assets.py` (Pillow + numpy).
The contract is `docs/ARCHITECTURE.md` section 3; colors come from `tools/palettes.md`.

```
python3 tools/gen_assets.py            # write assets/generated/*.png + manifest.json
python3 tools/gen_assets.py --check    # validate only (exit 1 on any error)
python3 tools/gen_assets.py --preview  # also assets/generated/_preview/*@4x.png + _contact_sheet@4x.png
```

Commit `assets/generated/*.png` and `manifest.json` (the game runs without Python);
`assets/generated/_preview/` is gitignored. Every error names `file:line`, the frame/tile/region
and the row, e.g. `tools/sprites/lucky.txt:57: frame 2 (down step b), row 5: expected 16 chars, got 15`.

## Common syntax

- `# ...` on its own line is a comment. Blank lines are ignored *between* blocks, not inside a pixel block.
- `name: foo` — sheet name (`[a-z][a-z0-9_]*`), unique across all three folders. It is the manifest key
  and the PNG name (`foo.png`; tilesets are `tiles_foo.png`).
- `palette:` followed by one `c = #rrggbb` line per color (`c = transparent` for see-through).
  Keys are single non-space characters; `#` is reserved for comments. Trailing `# notes` are fine.
- Every pixel row must be exactly the declared width; every char must be in the palette.

## Sprite sheet — `tools/sprites/<name>.txt`

```
name: blob
frame: 8x8
palette:
  . = transparent
  k = #141018
  p = #ff5fd2
anim: idle_down  frames: 0      fps: 1
anim: walk_down  frames: 0 1 0  fps: 8
anim: walk_right frames: 0 1 0  fps: 8  flipX: true   # same frames, entity flips the sprite
anim: pop        frames: 1      fps: 4  repeat: 0     # repeat defaults to -1 (loop)
variant: blob_rage  swap: p=#d83030                   # recolored copy -> blob_rage.png

frame 0: stand
..kkkk..
.kppppk.
kppppppk
kppppppk
kppppppk
kppppppk
.kppppk.
..kkkk..

frame 1: squash
........
........
..kkkk..
.kppppk.
kppppppk
kppppppk
kppppppk
.kkkkkk.
```

Frames are numbered `0, 1, 2…` in order and laid out left to right in one row of the PNG.
Manifest entry: `{ "type": "spritesheet", "frameWidth", "frameHeight", "frames",
"anims": [{ "key": "blob_walk_down", "frames": [0,1,0], "fps": 8, "repeat": -1, "flipX": false }] }`.
`key` is the full Phaser animation key (`<sheet>_<anim>`). A `variant:` gets its own manifest entry
with keys `<variant>_<anim>`; `from: other_sheet` lets a variant live in a different file.

Characters need at least `walk_down/up/left` (3 frames: stand, step-a, step-b) and `idle_down/up/left`;
`walk_right`/`idle_right` are the left frames with `flipX: true`. Overworld frames are 16x24 with the
feet on the bottom row (origin 0.5, 1).

## Tileset — `tools/tiles/<name>.txt`

```
name: minneapolis
tile: 16x16
palette: ...
tile snow:          # name used by map legends
solid: false        # optional, default false
(16 rows x 16 chars)
tile brick_wall:
solid: true
...
```

Tiles pack 16 per row into `assets/generated/tiles_<name>.png`; index = declaration order.
Manifest: `{ "type": "tileset", "tileWidth", "tileHeight", "tiles": { "snow": { "index": 0, "solid": false } } }`.
Ground tiles should be fully opaque and edge-free so they repeat seamlessly; props meant for the
`deco`/`over` layers (lamp posts, bags, dumpsters) use `.` around them so the ground shows through.

## UI atlas — `tools/ui/<name>.txt`

```
name: ui
frame: 8x8                # default region size
palette: ...
region win_tl:            # 8x8 from the default
...
region meter_on: 4x8      # explicit size
...
```

Regions are shelf-packed in declaration order into one PNG (max 128 px wide).
Manifest: `{ "type": "atlas", "frames": { "win_tl": { "x": 0, "y": 0, "w": 8, "h": 8 }, … } }`.

### Gear layers

A sprite file with a `layer: <base sheet>` line is a gear layer: the art for one piece of equipment on one
sheet (`docs/ARCHITECTURE.md` section 3.1). Name it `<base sheet>__<equipment id>`. It takes the base's frame
size and frame count, declares no `anim:` lines, and draws only the item.

```
name: blob__top_hat
layer: blob
frame: 8x8
palette:
  . = transparent
  k = #141018
piece hat: 4x2            # a small drawing, any size that fits a frame
.kk.
kkkk
place: frames: 0  piece: hat  at: 2,0     # stamp it on frame 0 with its top-left corner at x 2, y 0
place: frames: 1  piece: hat  at: 2,2     # the squash frame sits lower

frame 1: squash           # optional: a whole frame, drawn before the pieces
........
(8 rows)
```

Frames nothing is placed on stay empty. A layer's `variant:` is a recolored layer. Manifest entry:
`{ "type": "spritesheet", "frameWidth", "frameHeight", "frames", "layerOf": "blob", "anims": [] }`; variants of
any sheet also carry `"of": "<source sheet>"`. To see a look before running the game, composite the PNGs:
the layer goes straight over its base, pixel for pixel.

Layers only add pixels. If an item has to be absent sometimes, keep it out of the base sheet and make it a
layer (`phoenix_battle` has no bass; `phoenix_battle__beatup_bass` is the bass).

### Aliases and add-ons

- An **alias** (a second manifest key for the same drawing, e.g. `npc_intern` -> `intern`, `cop_b` ->
  `undercover_cop_b`, `ryan_slimed_battle` -> `ryan_possessed`) is an identity variant:
  `variant: npc_intern  swap: k=#141018`. The generator writes a second PNG + manifest entry with the
  alias's own `<alias>_<anim>` keys; the game never needs a lookup table.
- NPC idle sheets (`npc_*`, `intern`) carry `idle` (2 frames) plus `idle_down/up/left/right` (2 frames each,
  right = left flipped) so the engine's facing-based idle animates; only `npc_ska` and `stranger_tall` walk.
- Add-on animations on an existing sheet are **appended** as new frames after the last frame and declared
  with new `anim:` lines; never renumber existing frames or rename existing keys, because scripts reference
  `<sheet>_<anim>` by name.

## Audio: band recordings → MIDI → chiptune covers

Three tools turn a demo MP3 into a song file for the engine (`src/audio/README.md` has the format):

```
# 1. transcribe (Python 3.10 venv, see tools/audio_requirements.txt; Spleeter model in <model-path>/4stems/)
.venv-audio/bin/python -I tools/audio_to_midi.py "~/Dead Planet Demos/01 Spud Nothin.mp3" --name spud_nothin \
    --out music/midi/spud_nothin --model-path ~/spleeter_models
# 2. draft a song file from the MIDI (+ the .json next to it)
python3 -I tools/midi_to_song.py music/midi/spud_nothin/spud_nothin.mid --id band_spud_nothin --title "Spud Nothin" \
    --out src/audio/songs/band_spud_nothin.js [--bars 4-19,20-35] [--lead-octave 1] [--max-bars 64]
# 3. listen: render any registered song (or an unregistered --song file) through the real engine to a WAV
node tools/render_song.mjs band_spud_nothin --out scratch/spud.wav [--no-limiter] [--song path/to/draft.js]
```

`audio_to_midi.py` writes `<name>.mid` (Vocals, Guitar (other), Bass, Drums on channel 10, tempo map, section
markers), one `.mid` per stem and `<name>.json` (BPM and range, key guess, tuning, sections, note counts per
stem). Stems are separated with Spleeter 4stems (download `4stems.tar.gz` from the Spleeter v1.4.0 GitHub
release and extract it to `<model-path>/4stems/`); without Spleeter it falls back to an HPSS band split and
says so in the JSON. Pitched stems go through basic-pitch, drums through onset detection with a
kick/snare/hat/crash classifier, everything is quantized to a 16th grid relative to the tracked beats.

A song made in BeepBox (Export Song, JSON) needs no guessing. This prints its patterns and order, ready to paste under
the song's own voices:

```
python3 -I tools/beepbox_to_song.py music/beepbox/monsters.json --map 3=pulse1,0=gtr,1=pulse2+gtr2+gtr3,2=tri,4=noise,5=hats
```

`midi_to_song.py` is standard-library only. It reduces the MIDI to the engine's four voices (pulse1 vocal
melody, pulse2 guitar riff, triangle bass, noise kit + hats), dedupes identical bars into patterns and picks
a loop from the detected sections (`--bars` overrides it). Its summary on stderr includes fidelity numbers
(how many vocal onsets / kick-snare hits the reduction kept) — the draft still needs ears: `music/README.md`
has the notes on the six Dead Planet Demos covers.
