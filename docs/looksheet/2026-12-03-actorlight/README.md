# Pokémon in the world's light: the sheet (task EA2a)

The owner compares how Pokémon stand in the 3D world from these frames, then in play (docs/POOL_BASIN.md M1). Claude
builds the sheet and measures it; it does not pick. The treatments are the presets of `src/rules/actorlight.ts`, picked
on the page with `?actorlight=<preset>` (docs/RENDER3D.md "Pokémon in the world's light").

**The owner's verdict (2026-12-03):** "the recommended shade one", and "Make it the default". Since EA2a-P every 3D
view draws `shade` with no parameter, and the control `today` is gone. The marks and EA2a's results below stay as
written; section "EA2a-P" at the end checks the promotion.

## Pass marks

Written 2026-12-03, before any frame of the sheet was captured, and committed on their own so the order is on record
(docs/looksheet/README.md method; docs/ENVIRONMENT_ART.md 7.3).

1. **The switch off is today's frame.** A frame with no `actorlight` parameter and a frame with `actorlight=today` are
   byte-identical to the same pose captured from a build of `main` (1711450), at every sheet pose.
2. **In sun, the sprite keeps its drawn colours.** On the sun pose, inside the card's opaque pixels away from the cast
   and contact shadows, each preset's pixels equal today's within ±2 (8-bit sRGB, per channel, median over the card).
3. **In shade, the card darkens as the preset says.** On the shade pose (the card fully inside a wall's shadow at the
   fixed hour), the median luminance of the card's pixels, against today's, is within 0.05 of the preset's
   `(1 − shade) × tint` in linear light.
4. **Readability.** For the recommended preset: the roster camouflage lint (Q18.6) with the lit sprite colours passes in
   sun and in full shade on the `meadow` and `basin` bindings (`tests/actorlight.test.ts`); the signal check
   (`tools/three-signal.mjs`) and the visibility check (`tools/vischeck.mjs`, VR) pass with the preset on. A preset that
   fails any of these is still shown, marked fail, and is never offered as recommended.
5. **The frame stays within budget.** GPU time ≤ 4.0 ms p95 (`src/rules/styles/budgets.ts`) by `tools/s2perf.mjs` at
   1920 × 1080 on the WebGL 2 backend, S2's scene (240 actors frozen, the camera orbiting), on the range, for every
   preset; the cost over today is listed (docs/ENVIRONMENT_ART.md 6.8).
6. **A written comparison per pose**, by the owner's question: does the Pokémon look like it stands in the world, in sun
   and in shade, and can you still pick it out at once?

## The grid

- **Presets** (columns): `today` (the control), `cast`, `shade` (recommended, provisional), `world`.
- **Species** (rows): Tynamo (Tiny, the lowest eye), Charmander, Hariyama (Extra Large, 2.6 m), Eternatus (Extra Large,
  4.0 m, the largest drawn).
- **Tuning poses**, at the fixed hour (11:00, the sun 75° up):
  - `sun`: the firing field, at (2, 6) looking toward (0, −6), the dummies in frame;
  - `shade`: the shaded strip on the west face of a north wall, at (−29, −57) looking toward (−20, −57) (found by a ray
    to the sun over the range's top field: the strip is about 1 m wide, so a tall Pokémon is only partly in shade);
  - `low-sun` (information only, not the fixed hour): the `sun` pose at `tod=16`, where the cast shadow's shape shows.
- **Hold-out poses**, captured only at the end, never tuned against: the pond (16, 16) toward (26, 26) and the terrace
  (−22, 4) toward (−27, −6).

## Results (2026-12-03)

Build: `feat/ea2a-actor-light` (marks measured on f15b402's code with the tools of the sheet commit), against a build
of `main` 1711450; Apple M3 Max, Chrome's new headless mode on the real GPU (WebGPU), 1280 × 720 with the HUD. Frames:
`node tools/range3d.mjs <build>/index.html <frames> actorlight [holdout]`; marks and sheets: `npx tsx
tools/actorsheet.ts <frames> <main frames> docs/looksheet/2026-12-03-actorlight [--holdout]` (numbers in
`results.json`, `results-holdout.json`; the GPU runs in `perf-runs.jsonl`, one JSON line per run by
`node tools/s2perf.mjs <build>/index.html '[mesh=range&]backend=webgl&res=1920x1080[&actorlight=<preset>]' 8 3`; the
checks' output in `three-signal-<preset>.txt` and `vischeck-<preset>.txt`). The frames themselves are not committed
(about 70 MB); the sheets are.

| Mark | Result |
|---|---|
| 1. Switch off is today's frame | **pass**: at all 20 pose and species pairs (tuning and hold-out), the frames with no parameter equal `main`'s pixel for pixel, and `today` equals no parameter |
| 2. In sun, drawn colours | **pass**: every preset's card median difference against today is 0, 0, 0 (all four species) |
| 3. In shade, darkens as the preset says | **pass** for the cards fully in shade: Tynamo `shade` 0.751 (want 0.75), `world` 0.354 (0.35); Charmander `shade` 0.703 (0.75), `world` 0.303 (0.35). Hariyama (2.6 m: 0.926, 0.812) and Eternatus (4.0 m: 1.00) stand mostly above the 1 m shade strip: information only |
| 4. Readability | **pass** for `shade`, the recommended preset. The camouflage lint with the lit sprite colours, in sun and in full shade, on `meadow` and `basin`, for the range's targets and featured heroes and for the brief's Tynamo, Hariyama and Eternatus (`tests/actorlight.test.ts`). `three-signal` 32 of 32 ok and `vischeck` 7 of 7 ok for each of `cast`, `shade` and `world` (`three-signal-<preset>.txt`, `vischeck-<preset>.txt`). **`world` fails** the lint in full shade for the range's roster (`meadow`: Geodude on a station plate 50.8 %, line 50 %; `basin`: Geodude on cliff and wall sides 50.8 %), so it is shown and marked, not offered as recommended (ROADMAP F208). For Tynamo, Hariyama and Eternatus every preset passes; the worst is `world`, Tynamo on the `basin` floor in shade, 46.6 % |
| 5. Frame cost | **pass**: GPU p95 by `tools/s2perf.mjs`, WebGL 2, 1920 × 1080, 240 actors, below |

| GPU ms (p50 / p95) | today | cast | shade | world |
|---|---|---|---|---|
| S2's scene (the range on the adapter) | 1.54 / 2.08 | 1.50 / 2.18 | 1.71 / 2.23 | 1.51 / 2.17 |
| the 3D range (`mesh=range`) | 1.55 / 2.17 | 1.89 / 2.29 | 1.59 / 2.22 | 1.81 / 2.31 |

At most +0.15 ms p95 over today, within the run-to-run spread; draw calls 51 → 59–61 (S2) and 57 → 71–74 (3D range):
the contact discs and the cards' shadow-pass draws.

### 6. The written comparison

- **Sun** (`sun.jpg`, `sun-crops.jpg`): with `cast`, `shade` and `world` the grey oval goes and each Pokémon stands on a
  short shadow of its own shape plus, in `shade` and `world`, a soft dark spot under its feet. At 11:00 the sun is 75°
  up, so the own shadow lies mostly under the body (ROADMAP F206); the sprite's colours are unchanged (mark 2). It reads
  as standing on the grass rather than over a sticker; every Pokémon is as easy to pick out as today.
- **Shade** (`shade.jpg`, `shade-crops.jpg`): today and `cast` draw Tynamo and Charmander as bright as in sun against
  the shaded wall and grass. `shade` dims them a quarter with a slight cool lean: they sit in the shadow and still pop
  out. `world` dims them to the ground's own share: they belong to the shade most, but Charmander's yellow turns olive
  and the darker colours start to merge with the wall (the lint's failure, F208).
- **Low sun** (`low-sun.jpg`, `low-sun-crops.jpg`, `tod=16`, information only): the own shadow stretches out and its
  sprite shape is unmistakable (Eternatus' legs, Hariyama's arms); the oval cannot do that.
- **Hold-outs** (`pond`, `terrace`, both in sun): the same as the sun pose; nothing new went wrong. The decals' known
  overlap of a card's feet (F209) shows on Hariyama's contact spot.
- **Not shown by frames:** the treatments in motion and in a fight; that is the owner's play.

## EA2a-P: `shade` becomes the default (2026-12-03)

The promotion must not move a pixel of the treatment. Mark 1 now reads: **the frames with no parameter equal the
reference build's `actorlight=shade` frames, pixel for pixel, and each preset's frames equal the reference build's.**
The reference build is `main` 7570199, from before EA2a-P: its frames with no parameter draw the unlit card, the control
of marks 2 and 3, and its mask frames give the card's pixels, as in EA2a. Marks 2 to 5 stand as written.

Builds: `feat/ea2a-p-shade-default` 5fe6649 (the code, 803cba6 after its rebase onto `main` 064d337; the later
commits change the sheet tool, one test and records, no game code) and `main` 7570199, each built with `node scripts/build.mjs --out <dir>`; Apple M3 Max, Chrome's new
headless mode on the real GPU (WebGPU), 1280 × 720 with the HUD. Frames: `node tools/range3d.mjs <build>/index.html
<frames> actorlight [holdout]` on both builds (presets `none,cast,shade,world`); marks: `npx tsx tools/actorsheet.ts
<frames> <reference frames> <sheet dir> --tag ea2a-p [--holdout]` (`results-ea2a-p.json`,
`results-ea2a-p-holdout.json`; the contact sheets it renders equal EA2a's frames and are not committed); GPU:
`perf-runs-ea2a-p.jsonl`.

| Check | Result |
|---|---|
| 1. No parameter draws `shade` | **pass**: all 20 pose and species pairs (tuning and hold-out): the frame with no parameter equals the reference build's `actorlight=shade` frame, pixel for pixel. The control differs from it (12,017 to 143,929 pixels per frame), so the check is not empty |
| 1. The dev presets unchanged | **pass**: all 60 frames of `cast`, `shade` and `world` equal the reference build's |
| 2, 3. Marks as EA2a measured them | **pass**: every row of `results-ea2a-p*.json` (card pixels, median differences, luminance ratios, marks) equals EA2a's `results*.json`: Tynamo in shade 0.751, Charmander 0.703 for `shade` |
| `?shadow=0` | **pass**: on the sun, shade and low-sun poses × four species the player's card equals the reference build's `?shadow=0` card exactly (median difference 0, 0, 0; no differing pixel on the card), and the oval is drawn under it as on the reference (`blobsFiltered` keeps every oval without shadows; no contact disc). Elsewhere 0 to 308 pixels differ, in small groups off the card: the meadow's ambient petals (seen in the Charmander and Eternatus sun frames), which spawn from capture mode's one seeded random stream; three.js draws object ids from the same stream, so a page that builds a different number of objects moves the petals (F215; the reference's own unlit and `shade` frames differ the same way). Two captures of one configuration are byte-identical |
| 5. Frame cost | **pass**: GPU p95 by `tools/s2perf.mjs`, WebGL 2, 1920 × 1080, 240 actors, below |

| GPU ms (p50 / p95), no parameter | `main` 7570199 (the unlit card) | EA2a-P (`shade`) |
|---|---|---|
| S2's scene (the range on the adapter) | 1.55 / 1.80, 51 draw calls | 1.64 / 1.94, 61 draw calls |
| the 3D range (`mesh=range`) | 1.59 / 1.88, 57 draw calls | 1.67 / 1.96, 71 draw calls |

The default costs at most +0.14 ms p95 over the unlit card (EA2a measured `shade` at +0.15 and +0.05 ms; both within
the run-to-run spread; budget 4.0 ms).
